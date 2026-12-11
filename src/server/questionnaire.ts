// Recipient-facing questionnaire flow + look-ahead generation.
//
// While the recipient is on question N, question N+1 is generated in the background
// (using answers 1..N-1). Questions 1 and 2 are set by the admin.
import { normalizeAnswer, normalizeSpec, type PublicState, type QuestionRow } from '../shared/types.js';
import { get, run, type Row } from './db.js';
import { generateJson, getLlm } from './llm.js';
import { nextQuestionPrompt, OneQuestionSchema } from './prompts.js';
import { loadQuestions, loadSession } from './repo.js';

const RETRY_AFTER_MS = 4000;
const inflight = new Set<string>();

function nextIdx(qs: QuestionRow[]): number {
  let i = 1;
  while (qs.find((q) => q.idx === i)?.answer) i++;
  return i;
}

/** Make sure the current and the look-ahead question exist (or are being generated). */
function ensurePipeline(qn: Row) {
  const qs = loadQuestions(qn.id);
  const next = nextIdx(qs);
  for (const idx of [next, next + 1]) {
    if (idx > qn.question_count) continue;
    const q = get('SELECT status, updated_at FROM questions WHERE questionnaire_id = ? AND idx = ?', qn.id, idx);
    if (!q) {
      const ins = run(
        `INSERT OR IGNORE INTO questions (questionnaire_id, idx, status, source, updated_at) VALUES (?, ?, 'generating', 'ai', ?)`,
        qn.id,
        idx,
        Date.now(),
      );
      if (ins.changes) void generate(qn, idx);
    } else if (q.status === 'error' && Date.now() - q.updated_at > RETRY_AFTER_MS) {
      run(
        `UPDATE questions SET status = 'generating', error = NULL, updated_at = ? WHERE questionnaire_id = ? AND idx = ?`,
        Date.now(),
        qn.id,
        idx,
      );
      void generate(qn, idx);
    }
  }
}

async function generate(qn: Row, idx: number) {
  const key = `${qn.id}:${idx}`;
  if (inflight.has(key)) return;
  inflight.add(key);
  try {
    const s = loadSession(qn.session_id);
    if (!s) return;
    const { system, prompt } = nextQuestionPrompt(s, qn.id, !!qn.disguise, idx, qn.question_count);
    const out = await generateJson(getLlm(s.llmId), system, prompt, OneQuestionSchema);
    const spec = normalizeSpec(out.question);
    run(
      `UPDATE questions SET status = 'ready', spec = ?, error = NULL, updated_at = ? WHERE questionnaire_id = ? AND idx = ?`,
      JSON.stringify(spec),
      Date.now(),
      qn.id,
      idx,
    );
  } catch (e) {
    console.error(`question generation failed (questionnaire ${qn.id}, #${idx}):`, e);
    run(
      `UPDATE questions SET status = 'error', error = ?, updated_at = ? WHERE questionnaire_id = ? AND idx = ?`,
      String((e as Error)?.message ?? e).slice(0, 500),
      Date.now(),
      qn.id,
      idx,
    );
  } finally {
    inflight.delete(key);
  }
}

function state(qn: Row): PublicState {
  const qs = loadQuestions(qn.id);
  const next = nextIdx(qs);
  const total = qn.question_count;
  const done = next > total;
  const cur = qs.find((q) => q.idx === next);
  const ready = !done && cur?.status === 'ready' && cur.spec;
  return {
    intro: qn.intro,
    total,
    answered: Math.min(next - 1, total),
    done,
    pending: !done && !ready,
    current: ready ? { idx: next, spec: cur!.spec! } : null,
  };
}

const byToken = (token: string) => get('SELECT * FROM questionnaires WHERE token = ?', token);

export function getPublicState(token: string): PublicState | null {
  const qn = byToken(token);
  if (!qn) return null;
  if (!qn.opened_at) run('UPDATE questionnaires SET opened_at = ? WHERE id = ?', Date.now(), qn.id);
  if (!qn.completed_at) ensurePipeline(qn);
  return state(qn);
}

export class AnswerError extends Error {}

export function submitAnswer(token: string, idx: number, raw: unknown): PublicState | null {
  const qn = byToken(token);
  if (!qn) return null;
  const qs = loadQuestions(qn.id);
  const next = nextIdx(qs);
  // Double-submits (e.g. retry after a flaky connection) just return current state.
  if (idx !== next) return state(qn);
  const q = qs.find((x) => x.idx === idx);
  if (!q?.spec || q.status !== 'ready') throw new AnswerError('question not ready');
  let answer;
  try {
    answer = normalizeAnswer(q.spec, raw);
  } catch (e) {
    throw new AnswerError((e as Error).message);
  }
  const now = Date.now();
  run(
    'UPDATE questions SET answer = ?, answered_at = ? WHERE questionnaire_id = ? AND idx = ?',
    JSON.stringify(answer),
    now,
    qn.id,
    idx,
  );
  run('UPDATE sessions SET updated_at = ? WHERE id = ?', now, qn.session_id);
  if (idx >= qn.question_count) run('UPDATE questionnaires SET completed_at = ? WHERE id = ?', now, qn.id);
  else ensurePipeline(qn);
  return state(qn);
}
