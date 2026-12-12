// Types + helpers shared by server and client.

export const QUESTION_TYPES = ['single', 'multi', 'rating', 'this_or_that'] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export interface QuestionSpec {
  type: QuestionType;
  text: string;
  options: string[]; // empty for rating
  minLabel: string; // rating only
  maxLabel: string; // rating only
}

export interface Answer {
  skipped: boolean;
  choices: string[]; // single / multi / this_or_that
  rating: number | null; // 1..5
}

export interface Person {
  id: number;
  name: string;
  facts: string[];
}

export interface QuestionRow {
  idx: number; // 1-based
  status: 'ready' | 'generating' | 'error';
  source: 'admin' | 'ai';
  spec: QuestionSpec | null;
  answer: Answer | null;
  error: string | null;
}

export interface Questionnaire {
  id: number;
  token: string;
  questionCount: number;
  disguise: boolean;
  intro: string;
  createdAt: number;
  openedAt: number | null;
  completedAt: number | null;
  questions: QuestionRow[];
}

export interface Suggestion {
  id: number;
  title: string;
  reason: string;
  status: 'new' | 'starred' | 'dismissed';
  createdAt: number;
}

export interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
}

export interface SessionSummary {
  id: number;
  title: string;
  personId: number | null;
  personName: string | null;
  llmId: string;
  language: string;
  updatedAt: number;
  questionnaireCount: number;
  suggestionCount: number;
}

export interface SessionDetail {
  id: number;
  title: string;
  personId: number | null;
  person: Person | null;
  facts: string[];
  llmId: string;
  language: string;
  createdAt: number;
  updatedAt: number;
  questionnaires: Questionnaire[];
  suggestions: Suggestion[];
  chat: ChatMessage[];
}

export type FactTarget = 'person' | 'session';

/** AI-proposed fact distilled from questionnaire answers; not saved until admin accepts. */
export interface ProposedFact {
  text: string;
  target: FactTarget;
}

export interface LlmInfo {
  id: string;
  name: string;
}

/** What the recipient sees. Must never contain facts or suggestions. */
export interface PublicState {
  intro: string;
  total: number;
  answered: number;
  done: boolean;
  pending: boolean; // next question still being generated
  current: { idx: number; spec: QuestionSpec } | null;
}

const LIMITS: Record<QuestionType, [number, number]> = {
  single: [2, 6],
  multi: [2, 8],
  this_or_that: [2, 2],
  rating: [0, 0],
};

const clip = (s: unknown, n: number) => String(s ?? '').trim().slice(0, n);

/** Normalize + validate a question spec. Throws on unusable input. */
export function normalizeSpec(raw: unknown): QuestionSpec {
  const r = (raw ?? {}) as Record<string, unknown>;
  const type = r.type as QuestionType;
  if (!QUESTION_TYPES.includes(type)) throw new Error(`invalid question type: ${String(r.type)}`);
  const text = clip(r.text, 200);
  if (!text) throw new Error('question text is empty');
  const [min, max] = LIMITS[type];
  let options: string[] = [];
  if (max > 0) {
    const seen = new Set<string>();
    for (const o of Array.isArray(r.options) ? r.options : []) {
      const v = clip(o, 60);
      if (v && !seen.has(v.toLowerCase())) {
        seen.add(v.toLowerCase());
        options.push(v);
      }
    }
    options = options.slice(0, max);
    if (options.length < min) throw new Error(`${type} needs at least ${min} options`);
  }
  return {
    type,
    text,
    options,
    minLabel: type === 'rating' ? clip(r.minLabel, 40) || 'Not at all' : '',
    maxLabel: type === 'rating' ? clip(r.maxLabel, 40) || 'Love it' : '',
  };
}

/** Validate an answer against its question. Throws on invalid answers. */
export function normalizeAnswer(spec: QuestionSpec, raw: unknown): Answer {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (r.skipped === true) return { skipped: true, choices: [], rating: null };
  if (spec.type === 'rating') {
    const n = Number(r.rating);
    if (!Number.isInteger(n) || n < 1 || n > 5) throw new Error('rating must be 1-5');
    return { skipped: false, choices: [], rating: n };
  }
  const choices = (Array.isArray(r.choices) ? r.choices : []).map(String);
  if (!choices.every((c) => spec.options.includes(c))) throw new Error('unknown option');
  const uniq = [...new Set(choices)];
  if (spec.type === 'multi' ? uniq.length < 1 : uniq.length !== 1) throw new Error('invalid number of choices');
  return { skipped: false, choices: uniq, rating: null };
}

export function formatAnswer(spec: QuestionSpec, a: Answer): string {
  if (a.skipped) return '(skipped / not sure)';
  if (spec.type === 'rating') return `${a.rating}/5 (1 = ${spec.minLabel}, 5 = ${spec.maxLabel})`;
  return a.choices.join(', ');
}
