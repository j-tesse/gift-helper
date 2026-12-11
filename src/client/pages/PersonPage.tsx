import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { Person, SessionSummary } from '../../shared/types';
import { api, timeAgo } from '../api';
import { FactList } from '../components/FactList';

type PersonFull = Person & { sessions: SessionSummary[] };

export function PersonPage() {
  const { id } = useParams();
  const [p, setP] = useState<PersonFull | null>(null);
  const [err, setErr] = useState('');
  const nav = useNavigate();

  useEffect(() => {
    api<PersonFull>('GET', `/api/people/${id}`).then(setP, (e) => setErr(e.message));
  }, [id]);

  if (err) return <p className="error page">{err}</p>;
  if (!p) return null;

  const save = async (patch: Partial<Person>) => {
    const u = await api<Person>('PUT', `/api/people/${id}`, patch);
    setP({ ...p, ...u });
  };
  const del = async () => {
    if (!confirm(`Delete ${p.name}? Their sessions are kept but lose the link.`)) return;
    await api('DELETE', `/api/people/${id}`);
    nav('/people');
  };

  return (
    <div className="page">
      <div className="card">
        <input
          className="title-input"
          defaultValue={p.name}
          key={p.name}
          onBlur={(e) => e.target.value.trim() && e.target.value !== p.name && save({ name: e.target.value })}
        />
        <h3>Facts</h3>
        <p className="muted small">Things that stay true across occasions: hobbies, sizes, dislikes, what they already own…</p>
        <FactList facts={p.facts} onChange={(facts) => save({ facts })} />
      </div>

      <h2>Sessions</h2>
      {p.sessions.length === 0 && <p className="muted">None yet.</p>}
      <div className="list">
        {p.sessions.map((s) => (
          <Link key={s.id} to={`/sessions/${s.id}`} className="card list-item">
            <strong>{s.title}</strong>
            <span className="muted small">{timeAgo(s.updatedAt)}</span>
          </Link>
        ))}
      </div>
      <button className="danger" onClick={del}>
        Delete person
      </button>
    </div>
  );
}
