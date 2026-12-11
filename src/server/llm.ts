import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { config, type LlmConfig } from './config.js';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

/** Resolve an llm id from a session; falls back to default if it was removed from config. */
export function getLlm(id?: string | null): LlmConfig {
  return config.llms.find((l) => l.id === id) ?? config.llms.find((l) => l.id === config.defaultLlm)!;
}

const anthropicClients = new Map<string, Anthropic>();
function anthropic(l: LlmConfig): Anthropic {
  let c = anthropicClients.get(l.id);
  if (!c) anthropicClients.set(l.id, (c = new Anthropic({ apiKey: l.apiKey })));
  return c;
}

/** Ask for JSON matching `schema`. Validated; retries once on bad output. */
export async function generateJson<S extends z.ZodType>(
  l: LlmConfig,
  system: string,
  prompt: string,
  schema: S,
): Promise<z.infer<S>> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (l.provider === 'anthropic') {
        const res = await anthropic(l).messages.parse({
          model: l.model,
          max_tokens: 16000,
          system,
          messages: [{ role: 'user', content: prompt }],
          output_config: { format: zodOutputFormat(schema), ...(l.effort ? { effort: l.effort } : {}) },
        });
        if (res.stop_reason === 'refusal') throw new Error('model refused the request');
        if (res.parsed_output == null) throw new Error(`no parsable output (stop_reason: ${res.stop_reason})`);
        return res.parsed_output as z.infer<S>;
      }
      const text = await openaiChat(l, system, [{ role: 'user', content: prompt }], {
        type: 'json_schema',
        json_schema: { name: 'output', schema: z.toJSONSchema(schema) },
      });
      return schema.parse(JSON.parse(extractJson(text)));
    } catch (e) {
      lastErr = e;
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) break;
    }
  }
  throw lastErr;
}

/** Plain-text chat completion. */
export async function chatText(l: LlmConfig, system: string, messages: ChatTurn[]): Promise<string> {
  if (l.provider === 'anthropic') {
    const res = await anthropic(l).messages.create({
      model: l.model,
      max_tokens: 16000,
      system,
      messages,
      ...(l.effort ? { output_config: { effort: l.effort } } : {}),
    });
    if (res.stop_reason === 'refusal') throw new Error('model refused the request');
    return res.content
      .flatMap((b) => (b.type === 'text' ? [b.text] : []))
      .join('')
      .trim();
  }
  return openaiChat(l, system, messages);
}

async function openaiChat(l: LlmConfig, system: string, messages: ChatTurn[], responseFormat?: unknown) {
  const res = await fetch(`${l.baseUrl!.replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(l.apiKey ? { authorization: `Bearer ${l.apiKey}` } : {}),
    },
    body: JSON.stringify({
      model: l.model,
      messages: [{ role: 'system', content: system }, ...messages],
      ...(responseFormat ? { response_format: responseFormat } : {}),
    }),
    signal: AbortSignal.timeout(180_000),
  });
  const body = (await res.json().catch(() => null)) as any;
  if (!res.ok) throw new Error(`${l.name}: HTTP ${res.status} ${body?.error?.message ?? ''}`.trim());
  const text = body?.choices?.[0]?.message?.content;
  if (typeof text !== 'string') throw new Error(`${l.name}: empty response`);
  return text.trim();
}

/** Tolerate code fences / chatter around JSON from less strict providers. */
function extractJson(text: string): string {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  return start >= 0 && end > start ? text.slice(start, end + 1) : text;
}
