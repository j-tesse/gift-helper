import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import type { Person, SessionDetail, SessionSummary } from '../../shared/types';
import { api, timeAgo } from '../api';

export function Sessions() {
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [title, setTitle] = useState('');
  const [personSel, setPersonSel] = useState('');
  const [newName, setNewName] = useState('');
  const [err, setErr] = useState('');
  const nav = useNavigate();

  useEffect(() => {
    api<SessionSummary[]>('GET', '/api/sessions').then(setSessions);
    api<Person[]>('GET', '/api/people').then(setPeople);
  }, []);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      const s = await api<SessionDetail>('POST', '/api/sessions', {
        title,
        personId: personSel && personSel !== 'new' ? Number(personSel) : null,
        newPersonName: personSel === 'new' ? newName : '',
      });
      nav(`/sessions/${s.id}`);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div className="page">
      <form className="card new-session" onSubmit={create}>
        <h2>New session</h2>
        <div className="row wrap">
          <input placeholder="e.g. Anna's 30th birthday" value={title} onChange={(e) => setTitle(e.target.value)} />
          <select value={personSel} onChange={(e) => setPersonSel(e.target.value)}>
            <option value="">— person —</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            <option value="new">+ new person…</option>
          </select>
          {personSel === 'new' && <input placeholder="Name" value={newName} onChange={(e) => setNewName(e.target.value)} />}
          <button className="primary" disabled={!title.trim() || (personSel === 'new' && !newName.trim())}>
            Create
          </button>
        </div>
        {err && <p className="error">{err}</p>}
      </form>

      <h2>Sessions</h2>
      {sessions?.length === 0 && <p className="muted">No sessions yet.</p>}
      <div className="list">
        {sessions?.map((s) => (
          <Link key={s.id} to={`/sessions/${s.id}`} className="card list-item">
            <div>
              <strong>{s.title}</strong>
              <div className="muted small">
                {s.personName ?? 'no person'} · {s.questionnaireCount} questionnaire{s.questionnaireCount === 1 ? '' : 's'} ·{' '}
                {s.suggestionCount} idea{s.suggestionCount === 1 ? '' : 's'}
              </div>
            </div>
            <span className="muted small">{timeAgo(s.updatedAt)}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
