import { useState } from 'react';
import type { SessionDetail, Suggestion } from '../../shared/types';
import { api } from '../api';

const ORDER: Record<Suggestion['status'], number> = { starred: 0, new: 1, dismissed: 2 };

export function Suggestions({ s, onChange }: { s: SessionDetail; onChange: (s: SessionDetail) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [showDismissed, setShowDismissed] = useState(false);

  const generate = async () => {
    setBusy(true);
    setErr('');
    try {
      onChange(await api<SessionDetail>('POST', `/api/sessions/${s.id}/suggestions/generate`));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const setStatus = async (g: Suggestion, status: Suggestion['status']) =>
    onChange(await api<SessionDetail>('PUT', `/api/suggestions/${g.id}`, { status }));

  const dismissedCount = s.suggestions.filter((g) => g.status === 'dismissed').length;
  const list = [...s.suggestions]
    .filter((g) => showDismissed || g.status !== 'dismissed')
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.createdAt - a.createdAt || a.id - b.id);

  return (
    <section className="card">
      <div className="row between">
        <h3>Gift ideas</h3>
        <button className="primary" onClick={generate} disabled={busy}>
          {busy ? 'Thinking…' : s.suggestions.length ? '✨ More ideas' : '✨ Suggest ideas'}
        </button>
      </div>
      <p className="muted small">⭐ to keep and refine, ✕ to rule out. The AI learns from both on the next round.</p>
      {err && <p className="error">{err}</p>}
      <ul className="suggestions">
        {list.map((g) => (
          <li key={g.id} className={g.status}>
            <div>
              <strong>{g.title}</strong>
              <div className="small">{g.reason}</div>
            </div>
            <div className="actions">
              <button className="icon" title="Star" onClick={() => setStatus(g, g.status === 'starred' ? 'new' : 'starred')}>
                {g.status === 'starred' ? '★' : '☆'}
              </button>
              <button className="icon" title={g.status === 'dismissed' ? 'Restore' : 'Rule out'} onClick={() => setStatus(g, g.status === 'dismissed' ? 'new' : 'dismissed')}>
                {g.status === 'dismissed' ? '↺' : '✕'}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {dismissedCount > 0 && (
        <button className="link small" onClick={() => setShowDismissed(!showDismissed)}>
          {showDismissed ? 'Hide' : 'Show'} {dismissedCount} ruled out
        </button>
      )}
    </section>
  );
}
