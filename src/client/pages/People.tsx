import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { Person } from '../../shared/types';
import { api } from '../api';

export function People() {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [name, setName] = useState('');

  const load = () => api<Person[]>('GET', '/api/people').then(setPeople);
  useEffect(() => void load(), []);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    await api('POST', '/api/people', { name });
    setName('');
    load();
  };

  return (
    <div className="page">
      <form className="card row" onSubmit={add}>
        <input placeholder="New person's name" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="primary" disabled={!name.trim()}>
          Add person
        </button>
      </form>
      <h2>People</h2>
      {people?.length === 0 && <p className="muted">No people yet.</p>}
      <div className="list">
        {people?.map((p) => (
          <Link key={p.id} to={`/people/${p.id}`} className="card list-item">
            <strong>{p.name}</strong>
            <span className="muted small">
              {p.facts.length} fact{p.facts.length === 1 ? '' : 's'}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
