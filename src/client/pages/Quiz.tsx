import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router';
import type { Answer, PublicState } from '../../shared/types';
import { api, ApiError } from '../api';

// Recipient-facing page. Only ever talks to /api/public.
export function Quiz() {
  const { token } = useParams();
  const [st, setSt] = useState<PublicState | null>(null);
  const [missing, setMissing] = useState(false);
  const [started, setStarted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [picked, setPicked] = useState<string[]>([]);

  const load = useCallback(async () => {
    try {
      setSt(await api<PublicState>('GET', `/api/public/q/${token}`));
      setErr('');
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setMissing(true);
      else setErr('Connection problem, retrying…');
    }
  }, [token]);

  useEffect(() => void load(), [load]);

  // Poll while the next question is still being prepared (or after a network hiccup).
  useEffect(() => {
    if (!st?.pending && !err) return;
    const t = setTimeout(load, err ? 2500 : 700);
    return () => clearTimeout(t);
  }, [st, err, load]);

  const answer = async (a: Partial<Answer>) => {
    if (!st?.current || busy) return;
    setBusy(true);
    try {
      setSt(
        await api<PublicState>('POST', `/api/public/q/${token}/answer`, {
          idx: st.current.idx,
          answer: { skipped: false, choices: [], rating: null, ...a },
        }),
      );
      setPicked([]);
      setErr('');
    } catch (e) {
      setErr(e instanceof ApiError && e.status < 500 ? e.message : 'Could not save, please tap again.');
    } finally {
      setBusy(false);
    }
  };

  if (missing)
    return (
      <Shell>
        <p className="quiz-text">This link isn't valid (anymore).</p>
      </Shell>
    );
  if (!st) return <Shell>{err ? <p className="muted">{err}</p> : <Spinner />}</Shell>;

  if (st.done)
    return (
      <Shell>
        <div className="quiz-done">🎉</div>
        <p className="quiz-text">All done — thank you!</p>
        <p className="muted">You can close this page.</p>
      </Shell>
    );

  if (!started && st.answered === 0)
    return (
      <Shell>
        <p className="quiz-text">{st.intro || `${st.total} quick questions — just tap!`}</p>
        <button className="quiz-btn primary" onClick={() => setStarted(true)}>
          Let's go
        </button>
      </Shell>
    );

  const q = st.current;
  return (
    <Shell progress={st.answered / st.total}>
      {!q ? (
        <Spinner />
      ) : (
        <div className={`quiz-q ${busy ? 'busy' : ''}`} key={q.idx}>
          <div className="muted small">
            {q.idx} / {st.total}
          </div>
          <p className="quiz-text">{q.spec.text}</p>

          {q.spec.type === 'this_or_that' && (
            <div className="tot">
              <button className="quiz-btn" onClick={() => answer({ choices: [q.spec.options[0]] })}>
                {q.spec.options[0]}
              </button>
              <span className="muted">or</span>
              <button className="quiz-btn" onClick={() => answer({ choices: [q.spec.options[1]] })}>
                {q.spec.options[1]}
              </button>
            </div>
          )}

          {q.spec.type === 'single' && (
            <div className="opts-col">
              {q.spec.options.map((o) => (
                <button key={o} className="quiz-btn" onClick={() => answer({ choices: [o] })}>
                  {o}
                </button>
              ))}
            </div>
          )}

          {q.spec.type === 'multi' && (
            <>
              <div className="muted small">Pick all that apply</div>
              <div className="opts-col">
                {q.spec.options.map((o) => (
                  <button
                    key={o}
                    className={`quiz-btn ${picked.includes(o) ? 'on' : ''}`}
                    onClick={() => setPicked(picked.includes(o) ? picked.filter((x) => x !== o) : [...picked, o])}
                  >
                    {picked.includes(o) ? '✓ ' : ''}
                    {o}
                  </button>
                ))}
              </div>
              <button className="quiz-btn primary" disabled={!picked.length} onClick={() => answer({ choices: picked })}>
                Next
              </button>
            </>
          )}

          {q.spec.type === 'rating' && (
            <>
              <div className="rating">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} className="quiz-btn" onClick={() => answer({ rating: n })}>
                    {n}
                  </button>
                ))}
              </div>
              <div className="row between muted small">
                <span>{q.spec.minLabel}</span>
                <span>{q.spec.maxLabel}</span>
              </div>
            </>
          )}

          <button className="link muted skip" onClick={() => answer({ skipped: true })}>
            Not sure / skip
          </button>
        </div>
      )}
      {err && <p className="error small">{err}</p>}
    </Shell>
  );
}

function Shell({ children, progress }: { children: React.ReactNode; progress?: number }) {
  return (
    <div className="quiz">
      {progress !== undefined && (
        <div className="progress">
          <div style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}
      <div className="quiz-card">{children}</div>
    </div>
  );
}

const Spinner = () => <div className="spinner" aria-label="loading" />;
