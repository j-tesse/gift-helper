import fs from 'node:fs';
import path from 'node:path';

export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';

export interface LlmConfig {
  id: string;
  name: string;
  provider: 'anthropic' | 'openai';
  model: string;
  apiKey?: string;
  baseUrl?: string; // openai-compatible only
  effort?: Effort; // anthropic only
}

export interface AppConfig {
  port: number;
  bindAddress: string; // host interface docker publishes on (used by start.sh)
  adminPassword: string;
  llms: LlmConfig[];
  defaultLlm: string;
}

// Home dir holds config.json + data/. `--home <dir>` (set in Dockerfile), else cwd.
const homeArg = process.argv.indexOf('--home');
export const HOME = path.resolve(homeArg >= 0 ? process.argv[homeArg + 1] : process.cwd());
export const CONFIG_PATH = path.join(HOME, 'config.json');
export const DATA_DIR = path.join(HOME, 'data');

const PLACEHOLDER_PASSWORD = 'CHANGE-ME';
const PLACEHOLDER_KEY = 'sk-ant-REPLACE-ME';

const SAMPLE: AppConfig = {
  port: 8480,
  bindAddress: '127.0.0.1',
  adminPassword: PLACEHOLDER_PASSWORD,
  defaultLlm: 'claude',
  llms: [
    {
      id: 'claude',
      name: 'Claude Opus 5.5',
      provider: 'anthropic',
      model: 'claude-opus-5-5',
      apiKey: PLACEHOLDER_KEY,
      effort: 'low',
    },
    {
      id: 'ollama',
      name: 'Ollama (local)',
      provider: 'openai',
      baseUrl: 'http://host.docker.internal:11434/v1',
      model: 'llama3.1',
      apiKey: '',
    },
  ],
};

function fail(lines: string[]): never {
  const bar = '='.repeat(72);
  console.error(`\n${bar}\n${lines.join('\n')}\n${bar}\n`);
  process.exit(1);
}

export function loadConfig(): AppConfig {
  if (!fs.existsSync(CONFIG_PATH)) {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(SAMPLE, null, 2) + '\n');
    fail([
      'No config.json found - a sample was created at:',
      `  ${CONFIG_PATH}`,
      '',
      'Fill it out before starting again:',
      '  - adminPassword: password for the main UI',
      '  - llms: at least one model (anthropic needs apiKey; openai-compatible',
      '    needs baseUrl, e.g. OpenAI, OpenRouter or Ollama)',
      '  - defaultLlm: id of the model new sessions use',
      '  - port / bindAddress: where the container is published',
    ]);
  }

  let c: AppConfig;
  try {
    c = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch (e) {
    fail([`config.json is not valid JSON:`, `  ${(e as Error).message}`, `File: ${CONFIG_PATH}`]);
  }

  const errs: string[] = [];
  if (!Number.isInteger(c.port) || c.port < 1 || c.port > 65535) errs.push('port must be an integer 1-65535');
  if (typeof c.bindAddress !== 'string' || !c.bindAddress) c.bindAddress = '127.0.0.1';
  if (typeof c.adminPassword !== 'string' || !c.adminPassword || c.adminPassword === PLACEHOLDER_PASSWORD)
    errs.push('adminPassword must be set (and not "CHANGE-ME")');
  if (!Array.isArray(c.llms) || c.llms.length === 0) errs.push('llms must list at least one model');
  const ids = new Set<string>();
  for (const [i, l] of (Array.isArray(c.llms) ? c.llms : []).entries()) {
    const at = `llms[${i}]${l?.id ? ` ("${l.id}")` : ''}`;
    if (!l?.id) errs.push(`${at}: id missing`);
    else if (ids.has(l.id)) errs.push(`${at}: duplicate id`);
    ids.add(l?.id);
    if (!l?.name) l.name = l?.id;
    if (!l?.model) errs.push(`${at}: model missing`);
    if (l?.provider === 'anthropic') {
      if (!l.apiKey || l.apiKey === PLACEHOLDER_KEY) errs.push(`${at}: apiKey missing (or still the placeholder)`);
    } else if (l?.provider === 'openai') {
      if (!l.baseUrl) errs.push(`${at}: baseUrl missing (e.g. https://api.openai.com/v1)`);
    } else errs.push(`${at}: provider must be "anthropic" or "openai"`);
  }
  if (!c.defaultLlm && ids.size) c.defaultLlm = c.llms[0].id;
  else if (!ids.has(c.defaultLlm)) errs.push(`defaultLlm "${c.defaultLlm}" is not one of the llms ids`);

  if (errs.length) fail(['config.json is incomplete:', ...errs.map((e) => `  - ${e}`), '', `File: ${CONFIG_PATH}`]);
  return c;
}

export const config: AppConfig = loadConfig();
