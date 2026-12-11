import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { SessionDetail } from '../../shared/types';
import { api } from '../api';

export function Chat({ s, onChange }: { s: SessionDetail; onChange: (s: SessionDetail) => void }) {
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => end.current?.scrollIntoView({ block: 'nearest' }), [s.chat.length, pending]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content) return;
    setPending(content);
    setDraft('');
    setErr('');
    try {
      onChange(await api<SessionDetail>('POST', `/api/sessions/${s.id}/chat`, { content }));
    } catch (e) {
      setErr((e as Error).message);
      setDraft(content);
    } finally {
      setPending(null);
    }
  };
  const clear = async () => {
    if (confirm('Clear the chat?')) onChange(await api<SessionDetail>('DELETE', `/api/sessions/${s.id}/chat`));
  };

  return (
    <section className="card chat">
      <div className="row between">
        <h3>Chat</h3>
        {s.chat.length > 0 && (
          <button className="link small" onClick={clear}>
            Clear
          </button>
        )}
      </div>
      <div className="messages">
        {s.chat.length === 0 && !pending && <p className="muted small">Ask the AI anything about this gift — it sees all facts, answers and ideas.</p>}
        {s.chat.map((m) => (
          <div key={m.id} className={`msg ${m.role}`}>
            {m.content}
          </div>
        ))}
        {pending && (
          <>
            <div className="msg user">{pending}</div>
            <div className="msg assistant muted">…</div>
          </>
        )}
        <div ref={end} />
      </div>
      {err && <p className="error">{err}</p>}
      <form className="row" onSubmit={send}>
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="e.g. Which of the starred ideas fits best?" disabled={!!pending} />
        <button className="primary" disabled={!!pending || !draft.trim()}>
          Send
        </button>
      </form>
    </section>
  );
}
