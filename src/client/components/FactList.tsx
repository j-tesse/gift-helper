import { useState, type KeyboardEvent } from 'react';

/** Editable list of free-text facts. Calls onChange with the full new list. */
export function FactList({
  facts,
  onChange,
  placeholder = 'Add a fact, press Enter',
}: {
  facts: string[];
  onChange: (facts: string[]) => void;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState('');

  const add = () => {
    const v = draft.trim();
    if (!v) return;
    onChange([...facts, v]);
    setDraft('');
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      add();
    }
  };

  return (
    <div className="facts">
      {facts.length === 0 && <p className="muted small">Nothing yet.</p>}
      <ul>
        {facts.map((f, i) => (
          <li key={`${i}:${f}`}>
            <input
              defaultValue={f}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v === f) return;
                const next = [...facts];
                if (v) next[i] = v;
                else next.splice(i, 1);
                onChange(next);
              }}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            />
            <button className="icon" title="Remove" onClick={() => onChange(facts.filter((_, j) => j !== i))}>
              ×
            </button>
          </li>
        ))}
      </ul>
      <div className="row">
        <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} placeholder={placeholder} />
        <button onClick={add} disabled={!draft.trim()}>
          Add
        </button>
      </div>
    </div>
  );
}
