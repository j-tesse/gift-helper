import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import { api } from './api';
import { Login } from './pages/Login';
import { People } from './pages/People';
import { PersonPage } from './pages/PersonPage';
import { Quiz } from './pages/Quiz';
import { SessionPage } from './pages/SessionPage';
import { Sessions } from './pages/Sessions';
import './style.css';

function Admin() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const nav = useNavigate();
  const loc = useLocation();

  useEffect(() => {
    api('GET', '/api/me').then(
      () => setAuthed(true),
      () => setAuthed(false),
    );
    const onUnauth = () => setAuthed(false);
    window.addEventListener('gh:unauthorized', onUnauth);
    return () => window.removeEventListener('gh:unauthorized', onUnauth);
  }, []);

  if (authed === null) return null;
  if (!authed) return <Login onLogin={() => setAuthed(true)} />;

  const logout = async () => {
    await api('POST', '/api/logout');
    setAuthed(false);
    nav('/');
  };

  return (
    <div className="admin">
      <header className="topbar">
        <Link to="/" className="brand">
          🎁 Gift Helper
        </Link>
        <nav>
          <NavLink to="/" end className={() => (loc.pathname.startsWith('/sessions') || loc.pathname === '/' ? 'active' : '')}>
            Sessions
          </NavLink>
          <NavLink to="/people">People</NavLink>
          <button className="link" onClick={logout}>
            Log out
          </button>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Sessions />} />
          <Route path="/sessions/:id" element={<SessionPage />} />
          <Route path="/people" element={<People />} />
          <Route path="/people/:id" element={<PersonPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/q/:token" element={<Quiz />} />
        <Route path="*" element={<Admin />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
