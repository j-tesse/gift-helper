// Row -> DTO mapping and loaders.
import type {
  ChatMessage,
  Person,
  Questionnaire,
  QuestionRow,
  SessionDetail,
  SessionSummary,
  Suggestion,
} from '../shared/types.js';
import { all, get, type Row } from './db.js';
import { getLlm } from './llm.js';

const json = <T>(s: string | null | undefined, fallback: T): T => (s ? (JSON.parse(s) as T) : fallback);

export const toPerson = (r: Row): Person => ({ id: r.id, name: r.name, facts: json(r.facts, []) });

export const toQuestion = (r: Row): QuestionRow => ({
  idx: r.idx,
  status: r.status,
  source: r.source,
  spec: json(r.spec, null),
  answer: json(r.answer, null),
  error: r.error ?? null,
});

export function loadQuestions(questionnaireId: number): QuestionRow[] {
  return all('SELECT * FROM questions WHERE questionnaire_id = ? ORDER BY idx', questionnaireId).map(toQuestion);
}

export const toQuestionnaire = (r: Row): Questionnaire => ({
  id: r.id,
  token: r.token,
  questionCount: r.question_count,
  disguise: !!r.disguise,
  intro: r.intro,
  createdAt: r.created_at,
  openedAt: r.opened_at ?? null,
  completedAt: r.completed_at ?? null,
  questions: loadQuestions(r.id),
});

export function loadPerson(id: number | null | undefined): Person | null {
  if (id == null) return null;
  const r = get('SELECT * FROM people WHERE id = ?', id);
  return r ? toPerson(r) : null;
}

export function loadSessionSummaries(where = '', ...params: any[]): SessionSummary[] {
  return all(
    `SELECT s.*, p.name AS person_name,
       (SELECT COUNT(*) FROM questionnaires q WHERE q.session_id = s.id) AS qn_count,
       (SELECT COUNT(*) FROM suggestions g WHERE g.session_id = s.id AND g.status != 'dismissed') AS sg_count
     FROM sessions s LEFT JOIN people p ON p.id = s.person_id ${where}
     ORDER BY s.updated_at DESC`,
    ...params,
  ).map((r) => ({
    id: r.id,
    title: r.title,
    personId: r.person_id ?? null,
    personName: r.person_name ?? null,
    llmId: getLlm(r.llm_id).id,
    language: r.language,
    updatedAt: r.updated_at,
    questionnaireCount: r.qn_count,
    suggestionCount: r.sg_count,
  }));
}

export function loadSession(id: number): SessionDetail | null {
  const r = get('SELECT * FROM sessions WHERE id = ?', id);
  if (!r) return null;
  return {
    id: r.id,
    title: r.title,
    personId: r.person_id ?? null,
    person: loadPerson(r.person_id),
    facts: json(r.facts, []),
    llmId: getLlm(r.llm_id).id,
    language: r.language,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    questionnaires: all('SELECT * FROM questionnaires WHERE session_id = ? ORDER BY created_at', id).map(
      toQuestionnaire,
    ),
    suggestions: all('SELECT * FROM suggestions WHERE session_id = ? ORDER BY created_at, id', id).map(
      (s): Suggestion => ({ id: s.id, title: s.title, reason: s.reason, status: s.status, createdAt: s.created_at }),
    ),
    chat: all('SELECT * FROM chat_messages WHERE session_id = ? ORDER BY id', id).map(
      (m): ChatMessage => ({ id: m.id, role: m.role, content: m.content, createdAt: m.created_at }),
    ),
  };
}
