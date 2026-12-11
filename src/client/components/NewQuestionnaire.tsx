import { useState } from 'react';
import type { QuestionSpec, SessionDetail } from '../../shared/types';
import { api } from '../api';
import { blankSpec, QuestionEditor } from './QuestionEditor';

const defaultIntro = (name: string | undefined, n: number, disguise: boolean) =>
  disguise
    ? `Hey${name ? ` ${name}` : ''}! Quick ${n}-question this-or-that quiz — just tap your answers. Takes about a minute ✨`
    : `Hey${name ? ` ${name}` : ''}! Someone wants to get you something nice 🎁 Answer ${n} quick questions to help them out — just tap.`;

export function NewQuestionnaire({ s, onCreated, onCancel }: { s: SessionDetail; onCreated: (s: SessionDetail) => void; onCancel: () => void }) {
  const [count, setCount] = useState(8);
  const [disguise, setDisguise] = useState(true);
  const [intro, setIntro] = useState(defaultIntro(s.person?.name, 8, true));
  const [introTouched, setIntroTouched] = useState(false);
  const [qs, setQs] = useState<QuestionSpec[]>([blankSpec('this_or_that'), blankSpec('single')]);
  const [busy, setBusy] = useState<'' | 'suggest' | 'create'>('');
  const [err, setErr] = useState('');

  const updateIntro = (n: number, d: boolean) => !introTouched && setIntro(defaultIntro(s.person?.name, n, d));

  const suggest = async () => {
    setBusy('suggest');
    setErr('');
    try {
      setQs(await api<QuestionSpec[]>('POST', `/api/sessions/${s.id}/opening-questions`, { disguise }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  const create = async () => {
    setBusy('create');
    setErr('');
    try {
      const first = qs.map((q) => ({ ...q, options: q.options.map((o) => o.trim()).filter(Boolean) }));
      onCreated(await api<SessionDetail>('POST', `/api/sessions/${s.id}/questionnaires`, { questionCount: count, disguise, intro, first }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="card new-qn">
      <h3>New questionnaire</h3>
      <div className="row wrap">
        <label>
          Questions{' '}
          <input
            type="number"
            min={2}
            max={30}
            value={count}
            onChange={(e) => {
              const n = Number(e.target.value);
              setCount(n);
              updateIntro(n, disguise);
            }}
            className="narrow"
          />
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={disguise}
            onChange={(e) => {
              setDisguise(e.target.checked);
              updateIntro(count, e.target.checked);
            }}
          />
          Hide that it's about a gift
        </label>
      </div>
      <label className="block">
        Intro shown to recipient
        <textarea
          rows={2}
          value={intro}
          onChange={(e) => {
            setIntro(e.target.value);
            setIntroTouched(true);
          }}
        />
      </label>
      <div className="row between">
        <span className="muted small">First two questions (the rest adapts to answers)</span>
        <button onClick={suggest} disabled={!!busy}>
          {busy === 'suggest' ? 'Thinking…' : '✨ Suggest with AI'}
        </button>
      </div>
      {qs.map((q, i) => (
        <QuestionEditor key={i} n={i + 1} spec={q} onChange={(nq) => setQs(qs.map((x, j) => (j === i ? nq : x)))} />
      ))}
      {err && <p className="error">{err}</p>}
      <div className="row end">
        <button onClick={onCancel} disabled={!!busy}>
          Cancel
        </button>
        <button className="primary" onClick={create} disabled={!!busy}>
          {busy === 'create' ? 'Creating…' : 'Create & get link'}
        </button>
      </div>
    </div>
  );
}
