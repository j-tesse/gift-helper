import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { LlmInfo, Person, SessionDetail } from '../../shared/types';
import { api } from '../api';
import { Chat } from '../components/Chat';
import { FactList } from '../components/FactList';
import { NewQuestionnaire } from '../components/NewQuestionnaire';
import { QuestionnaireCard } from '../components/QuestionnaireCard';
import { Suggestions } from '../components/Suggestions';

export function SessionPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const [s, setS] = useState<SessionDetail | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [llms, setLlms] = useState<LlmInfo[]>([]);
  const [creating, setCreating] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(() => api<SessionDetail>('GET', `/api/sessions/${id}`).then(setS, (e) => setErr(e.message)), [id]);

  useEffect(() => {
    load();
    api<Person[]>('GET', '/api/people').then(setPeople);
    api<{ llms: LlmInfo[] }>('GET', '/api/llms').then((r) => setLlms(r.llms));
  }, [load]);

  // Live-update answers while a questionnaire is still open.
  const live = !!s?.questionnaires.some((q) => !q.completedAt);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => document.visibilityState === 'visible' && load(), 4000);
    return () => clearInterval(t);
  }, [live, load]);

  if (err) return <p className="error page">{err}</p>;
  if (!s) return null;

  const save = async (patch: Partial<SessionDetail>) => setS(await api<SessionDetail>('PUT', `/api/sessions/${s.id}`, patch));
  const savePersonFacts = async (facts: string[]) => {
    await api('PUT', `/api/people/${s.personId}`, { facts });
    load();
  };
  const del = async () => {
    if (!confirm(`Delete session "${s.title}" with all questionnaires, ideas and chat?`)) return;
    await api('DELETE', `/api/sessions/${s.id}`);
    nav('/');
  };

  return (
    <div className="page wide">
      <div className="card session-head">
        <input className="title-input" key={s.title} defaultValue={s.title} onBlur={(e) => e.target.value.trim() && e.target.value !== s.title && save({ title: e.target.value })} />
        <div className="row wrap">
          <label>
            Person{' '}
            <select value={s.personId ?? ''} onChange={(e) => save({ personId: e.target.value ? Number(e.target.value) : null })}>
              <option value="">— none —</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            AI{' '}
            <select value={s.llmId} onChange={(e) => save({ llmId: e.target.value })}>
              {llms.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Questionnaire language{' '}
            <input className="narrow-text" key={s.language} defaultValue={s.language} onBlur={(e) => e.target.value !== s.language && save({ language: e.target.value })} />
          </label>
          <button className="link danger small" onClick={del}>
            Delete session
          </button>
        </div>
      </div>

      <div className="cols">
        <div className="col">
          {s.person && (
            <section className="card">
              <h3>
                About <Link to={`/people/${s.person.id}`}>{s.person.name}</Link>
              </h3>
              <p className="muted small">Shared across all sessions for this person.</p>
              <FactList facts={s.person.facts} onChange={savePersonFacts} placeholder="e.g. loves hiking, owns a Kindle" />
            </section>
          )}
          <section className="card">
            <h3>Session notes</h3>
            <p className="muted small">Specific to this occasion: budget, deadline, who it's from…</p>
            <FactList facts={s.facts} onChange={(facts) => save({ facts })} placeholder="e.g. budget ~80€, 30th birthday" />
          </section>

          <div className="row between">
            <h3>Questionnaires</h3>
            {!creating && (
              <button className="primary" onClick={() => setCreating(true)}>
                + New
              </button>
            )}
          </div>
          {creating && (
            <NewQuestionnaire
              s={s}
              onCancel={() => setCreating(false)}
              onCreated={(ns) => {
                setS(ns);
                setCreating(false);
              }}
            />
          )}
          {s.questionnaires.length === 0 && !creating && <p className="muted small">None yet. Create one and send the link.</p>}
          {[...s.questionnaires].reverse().map((q) => (
            <QuestionnaireCard key={q.id} s={s} q={q} n={s.questionnaires.indexOf(q) + 1} onChange={setS} />
          ))}
        </div>

        <div className="col">
          <Suggestions s={s} onChange={setS} />
          <Chat s={s} onChange={setS} />
        </div>
      </div>
    </div>
  );
}
