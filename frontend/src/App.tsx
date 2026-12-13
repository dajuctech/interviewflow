import { useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';

import Home from './pages/Home';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Dashboard from './pages/Dashboard';
import JobDetails from './pages/JobDetails';
import InterviewSimulator from './pages/InterviewSimulator';
import SessionReport from './pages/SessionReport';
import Account from './pages/Account';
import Upgrade from './pages/Upgrade';

function ProtectedRoute({ children }: { children: JSX.Element }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return <div className="grid min-h-screen place-items-center text-slate-400">Loading…</div>;
  }
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  return children;
}

function NavBar() {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);

  const links = user
    ? [
        { to: '/dashboard', label: 'Dashboard' },
        { to: '/account', label: 'Account' },
      ]
    : [];

  return (
    <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/80 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link to={user ? '/dashboard' : '/'} className="flex items-center gap-2 font-bold">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white">IF</span>
          <span className="hidden sm:inline">InterviewFlow</span>
        </Link>

        <nav className="hidden items-center gap-1 sm:flex">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) =>
                `rounded-lg px-3 py-1.5 text-sm ${isActive ? 'bg-slate-800 text-white' : 'text-slate-300 hover:text-white'}`
              }
            >
              {l.label}
            </NavLink>
          ))}
          {user ? (
            <button className="btn-ghost ml-2" onClick={() => void signOut()}>
              Sign out
            </button>
          ) : (
            <>
              <Link to="/login" className="btn-ghost ml-2">
                Log in
              </Link>
              <Link to="/signup" className="btn-primary">
                Sign up
              </Link>
            </>
          )}
        </nav>

        <button
          className="rounded-lg border border-slate-700 p-2 sm:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-label="Toggle menu"
        >
          <span className="block h-0.5 w-5 bg-slate-200" />
          <span className="mt-1 block h-0.5 w-5 bg-slate-200" />
          <span className="mt-1 block h-0.5 w-5 bg-slate-200" />
        </button>
      </div>

      {open && (
        <div className="space-y-1 border-t border-slate-800 px-4 py-3 sm:hidden">
          {links.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="block rounded-lg px-3 py-2 text-slate-200 hover:bg-slate-800"
              onClick={() => setOpen(false)}
            >
              {l.label}
            </Link>
          ))}
          {user ? (
            <button
              className="btn-ghost w-full"
              onClick={() => {
                setOpen(false);
                void signOut();
              }}
            >
              Sign out
            </button>
          ) : (
            <div className="flex gap-2">
              <Link to="/login" className="btn-ghost flex-1" onClick={() => setOpen(false)}>
                Log in
              </Link>
              <Link to="/signup" className="btn-primary flex-1" onClick={() => setOpen(false)}>
                Sign up
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}

export default function App() {
  return (
    <div className="min-h-screen">
      <NavBar />
      <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/jobs/:id"
            element={
              <ProtectedRoute>
                <JobDetails />
              </ProtectedRoute>
            }
          />
          <Route
            path="/sessions/:id"
            element={
              <ProtectedRoute>
                <InterviewSimulator />
              </ProtectedRoute>
            }
          />
          <Route
            path="/sessions/:id/report"
            element={
              <ProtectedRoute>
                <SessionReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/account"
            element={
              <ProtectedRoute>
                <Account />
              </ProtectedRoute>
            }
          />
          <Route
            path="/upgrade"
            element={
              <ProtectedRoute>
                <Upgrade />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}
