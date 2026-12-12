import { useState } from 'react';
import type { FactTarget, ProposedFact, SessionDetail } from '../../shared/types';
import { api } from '../api';

type Draft = ProposedFact & { on: boolean };

/** Review AI-proposed facts from one questionnaire, then append the checked ones. */
export function ExtractFacts({ s, qnId, onChange }: { s: SessionDetail; qnId: number; onChange: (s: SessionDetail) => void }) {
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const extract = () =>
    run(async () => {
      const r = await api<{ facts: ProposedFact[] }>('POST', `/api/questionnaires/${qnId}/extract-facts`);
      setDrafts(r.facts.map((f) => ({ ...f, target: s.person ? f.target : 'session', on: true })));
    });
  const pick = (t: FactTarget) =>
    drafts!.filter((d) => d.on && d.target === t && d.text.trim()).map((d) => d.text.trim());
  const saveSelected = () =>
    run(async () => {
      onChange(await api<SessionDetail>('POST', `/api/sessions/${s.id}/facts/append`, { person: pick('person'), session: pick('session') }));
      setDrafts(null);
    });
  const patch = (i: number, p: Partial<Draft>) => setDrafts(drafts!.map((d, j) => (j === i ? { ...d, ...p } : d)));

  if (!drafts)
    return (
      <div className="extract">
        <button onClick={extract} disabled={busy}>
          {busy ? 'Extracting…' : '🧠 Extract facts'}
        </button>
        {err && <p className="error small">{err}</p>}
      </div>
    );

  const count = drafts.filter((d) => d.on && d.text.trim()).length;
  return (
    <div className="extract review">
      <h3>Proposed facts</h3>
      {drafts.length === 0 ? (
        <p className="muted small">Nothing new worth keeping.</p>
      ) : (
        <>
          <p className="muted small">Edit, untick, or move between person facts and session notes.</p>
          <ul>
            {drafts.map((d, i) => (
              <li key={i} className={d.on ? '' : 'off'}>
                <input type="checkbox" checked={d.on} onChange={(e) => patch(i, { on: e.target.checked })} />
                <input value={d.text} onChange={(e) => patch(i, { text: e.target.value })} />
                <div className="toggle">
                  {(['person', 'session'] as const).map((t) => (
                    <button
                      key={t}
                      className={d.target === t ? 'on' : ''}
                      disabled={t === 'person' && !s.person}
                      title={t === 'person' ? (s.person ? `Facts about ${s.person.name}` : 'Session has no person') : 'Session notes'}
                      onClick={() => patch(i, { target: t })}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {err && <p className="error small">{err}</p>}
      <div className="row end">
        <button onClick={() => setDrafts(null)} disabled={busy}>
          Cancel
        </button>
        {drafts.length > 0 && (
          <button className="primary" onClick={saveSelected} disabled={busy || count === 0}>
            {busy ? 'Saving…' : `Save selected (${count})`}
          </button>
        )}
      </div>
    </div>
  );
}
