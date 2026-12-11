import { useState, type FormEvent } from 'react';
import { api } from '../api';

export function Login({ onLogin }: { onLogin: () => void }) {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await api('POST', '/api/login', { password: pw });
      onLogin();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="center-page">
      <form className="card login" onSubmit={submit}>
        <h1>🎁 Gift Helper</h1>
        <input type="password" placeholder="Admin password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
        <button className="primary" disabled={busy || !pw}>
          Log in
        </button>
        {err && <p className="error">{err}</p>}
      </form>
    </div>
  );
}
