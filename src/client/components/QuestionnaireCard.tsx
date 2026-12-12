import { useState } from 'react';
import { formatAnswer, type Questionnaire, type SessionDetail } from '../../shared/types';
import { api, shareUrl, timeAgo } from '../api';
import { ExtractFacts } from './ExtractFacts';

export function QuestionnaireCard({ s, q, n, onChange }: { s: SessionDetail; q: Questionnaire; n: number; onChange: (s: SessionDetail) => void }) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(!q.completedAt);
  const answered = q.questions.filter((x) => x.answer).length;
  const hasRealAnswer = q.questions.some((x) => x.answer && !x.answer.skipped);
  const url = shareUrl(q.token);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      prompt('Copy this link', url);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const del = async () => {
    if (confirm('Delete this questionnaire and its answers? The link stops working.'))
      onChange(await api<SessionDetail>('DELETE', `/api/questionnaires/${q.id}`));
  };

  const status = q.completedAt
    ? `done ${timeAgo(q.completedAt)}`
    : q.openedAt
      ? `in progress · ${answered}/${q.questionCount}`
      : 'not opened yet';

  return (
    <div className="card qn">
      <div className="row between">
        <button className="link" onClick={() => setOpen(!open)}>
          <strong>
            {open ? '▾' : '▸'} Questionnaire {n}
          </strong>{' '}
          <span className={`badge ${q.completedAt ? 'ok' : q.openedAt ? 'warn' : ''}`}>{status}</span>
        </button>
        <button className="icon" title="Delete" onClick={del}>
          🗑
        </button>
      </div>
      <div className="row">
        <input readOnly value={url} onFocus={(e) => e.target.select()} />
        <button onClick={copy}>{copied ? 'Copied!' : 'Copy link'}</button>
      </div>
      {open && (
        <ol className="qa">
          {Array.from({ length: q.questionCount }, (_, i) => {
            const row = q.questions.find((x) => x.idx === i + 1);
            return (
              <li key={i}>
                {!row ? (
                  <span className="muted">— not generated yet</span>
                ) : row.status === 'generating' ? (
                  <span className="muted">generating…</span>
                ) : row.status === 'error' ? (
                  <span className="error small" title={row.error ?? ''}>
                    generation failed, retries when recipient waits ({row.error})
                  </span>
                ) : (
                  <>
                    <div>
                      {row.spec!.text} {row.source === 'admin' && <span className="muted small">(yours)</span>}
                    </div>
                    <div className={row.answer ? 'answer' : 'muted small'}>
                      {row.answer ? formatAnswer(row.spec!, row.answer) : row.spec!.options.join(' · ') || `${row.spec!.minLabel} → ${row.spec!.maxLabel}`}
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {hasRealAnswer && <ExtractFacts s={s} qnId={q.id} onChange={onChange} />}
    </div>
  );
}
