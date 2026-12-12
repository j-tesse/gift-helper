import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { normalizeSpec, type LlmInfo, type ProposedFact } from '../shared/types.js';
import { config } from './config.js';
import { all, db, get, run } from './db.js';
import { chatText, generateJson, getLlm } from './llm.js';
import {
  chatSystem,
  extractFactsPrompt,
  FactsSchema,
  openingQuestionsPrompt,
  suggestionsPrompt,
  SuggestionsSchema,
  TwoQuestionsSchema,
} from './prompts.js';
import { AnswerError, getPublicState, submitAnswer } from './questionnaire.js';
import { loadPerson, loadSession, loadSessionSummaries, toPerson } from './repo.js';

class HttpError extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg);
  }
}

const id = (req: Request) => {
  const n = Number(req.params.id);
  if (!Number.isInteger(n)) throw new HttpError(400, 'bad id');
  return n;
};
const str = (v: unknown, max = 500) => String(v ?? '').trim().slice(0, max);
const facts = (v: unknown) =>
  (Array.isArray(v) ? v : [])
    .map((x) => str(x, 1000))
    .filter(Boolean)
    .slice(0, 200);
const touch = (sessionId: number) => run('UPDATE sessions SET updated_at = ? WHERE id = ?', Date.now(), sessionId);

function session(sid: number) {
  const s = loadSession(sid);
  if (!s) throw new HttpError(404, 'session not found');
  return s;
}

function llmFailure(e: unknown): never {
  console.error('LLM call failed:', e);
  throw new HttpError(502, `AI request failed: ${(e as Error)?.message ?? e}`);
}

export function errorHandler(err: any, _req: Request, res: Response, _next: unknown) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err instanceof AnswerError) return res.status(400).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'internal error' });
}

// ---------- public (recipient) ----------

export const publicRouter = Router();

publicRouter.get('/q/:token', (req, res) => {
  const s = getPublicState(req.params.token);
  if (!s) throw new HttpError(404, 'not found');
  res.json(s);
});

publicRouter.post('/q/:token/answer', (req, res) => {
  const s = submitAnswer(req.params.token, Number(req.body?.idx), req.body?.answer);
  if (!s) throw new HttpError(404, 'not found');
  res.json(s);
});

// ---------- admin ----------

export const adminRouter = Router();

adminRouter.get('/me', (_req, res) => res.json({ ok: true }));

adminRouter.get('/llms', (_req, res) => {
  const llms: LlmInfo[] = config.llms.map((l) => ({ id: l.id, name: l.name }));
  res.json({ llms, defaultLlm: config.defaultLlm });
});

// people

adminRouter.get('/people', (_req, res) => {
  res.json(all('SELECT * FROM people ORDER BY name COLLATE NOCASE').map(toPerson));
});

adminRouter.post('/people', (req, res) => {
  const name = str(req.body?.name, 100);
  if (!name) throw new HttpError(400, 'name required');
  const r = run('INSERT INTO people (name, facts, created_at) VALUES (?, ?, ?)', name, JSON.stringify(facts(req.body?.facts)), Date.now());
  res.json(loadPerson(Number(r.lastInsertRowid)));
});

adminRouter.get('/people/:id', (req, res) => {
  const p = loadPerson(id(req));
  if (!p) throw new HttpError(404, 'person not found');
  res.json({ ...p, sessions: loadSessionSummaries('WHERE s.person_id = ?', p.id) });
});

adminRouter.put('/people/:id', (req, res) => {
  const p = loadPerson(id(req));
  if (!p) throw new HttpError(404, 'person not found');
  const name = req.body?.name !== undefined ? str(req.body.name, 100) || p.name : p.name;
  const f = req.body?.facts !== undefined ? facts(req.body.facts) : p.facts;
  run('UPDATE people SET name = ?, facts = ? WHERE id = ?', name, JSON.stringify(f), p.id);
  res.json(loadPerson(p.id));
});

adminRouter.delete('/people/:id', (req, res) => {
  run('DELETE FROM people WHERE id = ?', id(req));
  res.json({ ok: true });
});

// sessions

adminRouter.get('/sessions', (_req, res) => res.json(loadSessionSummaries()));

adminRouter.post('/sessions', (req, res) => {
  const title = str(req.body?.title, 200);
  if (!title) throw new HttpError(400, 'title required');
  let personId: number | null = req.body?.personId != null ? Number(req.body.personId) : null;
  const newName = str(req.body?.newPersonName, 100);
  if (newName) {
    personId = Number(run('INSERT INTO people (name, facts, created_at) VALUES (?, ?, ?)', newName, '[]', Date.now()).lastInsertRowid);
  } else if (personId != null && !loadPerson(personId)) throw new HttpError(400, 'unknown person');
  const now = Date.now();
  const r = run(
    'INSERT INTO sessions (title, person_id, facts, llm_id, language, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    title,
    personId,
    '[]',
    config.defaultLlm,
    'English',
    now,
    now,
  );
  res.json(session(Number(r.lastInsertRowid)));
});

adminRouter.get('/sessions/:id', (req, res) => res.json(session(id(req))));

adminRouter.put('/sessions/:id', (req, res) => {
  const s = session(id(req));
  const b = req.body ?? {};
  const title = b.title !== undefined ? str(b.title, 200) || s.title : s.title;
  let personId = s.personId;
  if (b.personId !== undefined) {
    personId = b.personId == null ? null : Number(b.personId);
    if (personId != null && !loadPerson(personId)) throw new HttpError(400, 'unknown person');
  }
  const f = b.facts !== undefined ? facts(b.facts) : s.facts;
  const llmId = b.llmId !== undefined ? getLlm(str(b.llmId)).id : s.llmId;
  const language = b.language !== undefined ? str(b.language, 50) || 'English' : s.language;
  run(
    'UPDATE sessions SET title = ?, person_id = ?, facts = ?, llm_id = ?, language = ?, updated_at = ? WHERE id = ?',
    title,
    personId,
    JSON.stringify(f),
    llmId,
    language,
    Date.now(),
    s.id,
  );
  res.json(session(s.id));
});

adminRouter.delete('/sessions/:id', (req, res) => {
  run('DELETE FROM sessions WHERE id = ?', id(req));
  res.json({ ok: true });
});

// questionnaires

adminRouter.post('/sessions/:id/opening-questions', async (req, res) => {
  const s = session(id(req));
  const { system, prompt } = openingQuestionsPrompt(s, req.body?.disguise !== false);
  const out = await generateJson(getLlm(s.llmId), system, prompt, TwoQuestionsSchema).catch(llmFailure);
  const qs = out.questions.flatMap((q) => {
    try {
      return [normalizeSpec(q)];
    } catch {
      return [];
    }
  });
  if (qs.length < 2) throw new HttpError(502, 'AI returned unusable questions, try again');
  res.json(qs.slice(0, 2));
});

adminRouter.post('/sessions/:id/questionnaires', (req, res) => {
  const s = session(id(req));
  const b = req.body ?? {};
  const count = Math.round(Number(b.questionCount));
  if (!(count >= 2 && count <= 30)) throw new HttpError(400, 'question count must be 2-30');
  const first = Array.isArray(b.first) ? b.first : [];
  if (first.length !== 2) throw new HttpError(400, 'exactly 2 opening questions required');
  let specs;
  try {
    specs = first.map(normalizeSpec);
  } catch (e) {
    throw new HttpError(400, `opening question: ${(e as Error).message}`);
  }
  const intro = str(b.intro, 1000);
  const token = crypto.randomBytes(16).toString('base64url');
  const now = Date.now();
  db.exec('BEGIN');
  try {
    const qnId = Number(
      run(
        'INSERT INTO questionnaires (session_id, token, question_count, disguise, intro, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        s.id,
        token,
        count,
        b.disguise === false ? 0 : 1,
        intro,
        now,
      ).lastInsertRowid,
    );
    specs.forEach((spec: unknown, i: number) =>
      run(
        `INSERT INTO questions (questionnaire_id, idx, status, source, spec, updated_at) VALUES (?, ?, 'ready', 'admin', ?, ?)`,
        qnId,
        i + 1,
        JSON.stringify(spec),
        now,
      ),
    );
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  touch(s.id);
  res.json(session(s.id));
});

adminRouter.delete('/questionnaires/:id', (req, res) => {
  const qn = get('SELECT session_id FROM questionnaires WHERE id = ?', id(req));
  if (!qn) throw new HttpError(404, 'not found');
  run('DELETE FROM questionnaires WHERE id = ?', id(req));
  res.json(session(qn.session_id));
});

adminRouter.post('/questionnaires/:id/extract-facts', async (req, res) => {
  const qn = get('SELECT session_id FROM questionnaires WHERE id = ?', id(req));
  if (!qn) throw new HttpError(404, 'not found');
  const s = session(qn.session_id);
  const answered = s.questionnaires.find((q) => q.id === id(req))!.questions.some((q) => q.spec && q.answer && !q.answer.skipped);
  if (!answered) throw new HttpError(400, 'no answers to extract from');
  const { system, prompt } = extractFactsPrompt(s, id(req));
  const out = await generateJson(getLlm(s.llmId), system, prompt, FactsSchema).catch(llmFailure);
  const seen = new Set([...(s.person?.facts ?? []), ...s.facts].map((f) => f.toLowerCase()));
  const proposed: ProposedFact[] = out.facts.flatMap((f) => {
    const text = str(f.text, 1000);
    if (!text || seen.has(text.toLowerCase())) return [];
    seen.add(text.toLowerCase());
    return [{ text, target: s.person && f.target === 'person' ? 'person' : 'session' }];
  });
  res.json({ facts: proposed });
});

// facts

/** Append facts server-side (no lost updates from stale client lists). */
adminRouter.post('/sessions/:id/facts/append', (req, res) => {
  const s = session(id(req));
  const person = facts(req.body?.person);
  const notes = facts(req.body?.session);
  if (person.length && !s.person) throw new HttpError(400, 'session has no person');
  db.exec('BEGIN');
  try {
    if (person.length) run('UPDATE people SET facts = ? WHERE id = ?', JSON.stringify(facts([...s.person!.facts, ...person])), s.person!.id);
    if (notes.length) run('UPDATE sessions SET facts = ? WHERE id = ?', JSON.stringify(facts([...s.facts, ...notes])), s.id);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  touch(s.id);
  res.json(session(s.id));
});

// suggestions

adminRouter.post('/sessions/:id/suggestions/generate', async (req, res) => {
  const s = session(id(req));
  const { system, prompt } = suggestionsPrompt(s);
  const out = await generateJson(getLlm(s.llmId), system, prompt, SuggestionsSchema).catch(llmFailure);
  const now = Date.now();
  for (const g of out.suggestions) {
    const title = str(g.title, 200);
    if (title) run('INSERT INTO suggestions (session_id, title, reason, created_at) VALUES (?, ?, ?, ?)', s.id, title, str(g.reason, 1000), now);
  }
  touch(s.id);
  res.json(session(s.id));
});

adminRouter.put('/suggestions/:id', (req, res) => {
  const g = get('SELECT session_id FROM suggestions WHERE id = ?', id(req));
  if (!g) throw new HttpError(404, 'not found');
  const status = str(req.body?.status);
  if (!['new', 'starred', 'dismissed'].includes(status)) throw new HttpError(400, 'bad status');
  run('UPDATE suggestions SET status = ? WHERE id = ?', status, id(req));
  res.json(session(g.session_id));
});

adminRouter.delete('/suggestions/:id', (req, res) => {
  const g = get('SELECT session_id FROM suggestions WHERE id = ?', id(req));
  if (!g) throw new HttpError(404, 'not found');
  run('DELETE FROM suggestions WHERE id = ?', id(req));
  res.json(session(g.session_id));
});

// chat

adminRouter.post('/sessions/:id/chat', async (req, res) => {
  const s = session(id(req));
  const content = str(req.body?.content, 8000);
  if (!content) throw new HttpError(400, 'message empty');
  const history = [...s.chat.map((m) => ({ role: m.role, content: m.content })), { role: 'user' as const, content }];
  const reply = await chatText(getLlm(s.llmId), chatSystem(s), history).catch(llmFailure);
  const now = Date.now();
  run(`INSERT INTO chat_messages (session_id, role, content, created_at) VALUES (?, 'user', ?, ?)`, s.id, content, now);
  run(`INSERT INTO chat_messages (session_id, role, content, created_at) VALUES (?, 'assistant', ?, ?)`, s.id, reply || '(empty reply)', now);
  touch(s.id);
  res.json(session(s.id));
});

adminRouter.delete('/sessions/:id/chat', (req, res) => {
  run('DELETE FROM chat_messages WHERE session_id = ?', id(req));
  res.json(session(id(req)));
});
