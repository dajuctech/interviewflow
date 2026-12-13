import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Usage } from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function Account() {
  const { user } = useAuth();
  const [usage, setUsage] = useState<Usage | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      setUsage(await api.usage());
    } catch (e) {
      setError((e as Error).message);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function downgrade() {
    setBusy(true);
    try {
      await api.downgrade();
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <h1 className="text-2xl font-bold">Account</h1>

      <div className="card space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-slate-400">Email</span>
          <span>{user?.email}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-slate-400">Plan</span>
          <span className="font-semibold uppercase">{usage?.plan ?? '…'}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-slate-400">Interviews this month</span>
          <span>
            {usage ? (usage.limit === null ? `${usage.used} (unlimited)` : `${usage.used} / ${usage.limit}`) : '…'}
          </span>
        </div>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}

      {usage?.plan === 'pro' ? (
        <button className="btn-ghost w-full" onClick={() => void downgrade()} disabled={busy}>
          {busy ? 'Updating…' : 'Switch back to Free'}
        </button>
      ) : (
        <Link to="/upgrade" className="btn-primary block text-center">Upgrade to Pro</Link>
      )}
    </div>
  );
}
