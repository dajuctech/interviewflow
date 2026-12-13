import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../services/api';

const PRO_FEATURES = [
  'Unlimited interviews',
  'Every rubric breakdown & report',
  'Voice answers with live transcription',
  'Full question-by-question history',
];

export default function Upgrade() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upgrade() {
    setBusy(true);
    setError(null);
    try {
      await api.upgrade();
      navigate('/account');
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="text-2xl font-bold">Upgrade to Pro</h1>
      <div className="card space-y-4">
        <div>
          <span className="text-4xl font-extrabold">$12</span>
          <span className="text-slate-400">/month</span>
        </div>
        <ul className="space-y-2 text-sm">
          {PRO_FEATURES.map((f) => (
            <li key={f} className="flex items-center gap-2">
              <span className="text-emerald-400">✓</span> {f}
            </li>
          ))}
        </ul>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button className="btn-primary w-full" onClick={() => void upgrade()} disabled={busy}>
          {busy ? 'Upgrading…' : 'Upgrade now'}
        </button>
        <p className="text-center text-xs text-slate-500">
          Demo billing — no real payment is taken. Wire Stripe Checkout before launch.
        </p>
      </div>
    </div>
  );
}
