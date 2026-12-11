import { QUESTION_TYPES, type QuestionSpec, type QuestionType } from '../../shared/types';

const LABELS: Record<QuestionType, string> = {
  single: 'Pick one',
  multi: 'Pick any',
  this_or_that: 'This or that',
  rating: 'Rating 1–5',
};

export const blankSpec = (type: QuestionType = 'single'): QuestionSpec => ({
  type,
  text: '',
  options: type === 'rating' ? [] : ['', ''],
  minLabel: type === 'rating' ? 'Not at all' : '',
  maxLabel: type === 'rating' ? 'Love it' : '',
});

export function QuestionEditor({ n, spec, onChange }: { n: number; spec: QuestionSpec; onChange: (s: QuestionSpec) => void }) {
  const set = (patch: Partial<QuestionSpec>) => onChange({ ...spec, ...patch });
  const setType = (type: QuestionType) => {
    if (type === 'rating') set({ type, options: [], minLabel: spec.minLabel || 'Not at all', maxLabel: spec.maxLabel || 'Love it' });
    else {
      let options = spec.options.length ? spec.options : ['', ''];
      if (type === 'this_or_that') options = [options[0] ?? '', options[1] ?? ''];
      set({ type, options });
    }
  };
  const setOpt = (i: number, v: string) => set({ options: spec.options.map((o, j) => (j === i ? v : o)) });
  const maxOpts = spec.type === 'multi' ? 8 : 6;

  return (
    <div className="qedit">
      <div className="row">
        <span className="qnum">Q{n}</span>
        <select value={spec.type} onChange={(e) => setType(e.target.value as QuestionType)}>
          {QUESTION_TYPES.map((t) => (
            <option key={t} value={t}>
              {LABELS[t]}
            </option>
          ))}
        </select>
      </div>
      <input placeholder="Question" value={spec.text} onChange={(e) => set({ text: e.target.value })} maxLength={200} />
      {spec.type === 'rating' ? (
        <div className="row">
          <input placeholder="1 =" value={spec.minLabel} onChange={(e) => set({ minLabel: e.target.value })} />
          <input placeholder="5 =" value={spec.maxLabel} onChange={(e) => set({ maxLabel: e.target.value })} />
        </div>
      ) : (
        <div className="opts">
          {spec.options.map((o, i) => (
            <div className="row" key={i}>
              <input placeholder={`Option ${i + 1}`} value={o} onChange={(e) => setOpt(i, e.target.value)} maxLength={60} />
              {spec.type !== 'this_or_that' && spec.options.length > 2 && (
                <button className="icon" onClick={() => set({ options: spec.options.filter((_, j) => j !== i) })}>
                  ×
                </button>
              )}
            </div>
          ))}
          {spec.type !== 'this_or_that' && spec.options.length < maxOpts && (
            <button className="link small" onClick={() => set({ options: [...spec.options, ''] })}>
              + option
            </button>
          )}
        </div>
      )}
    </div>
  );
}
