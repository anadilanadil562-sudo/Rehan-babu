import { AlertCircle, Loader2, Lock, Mail, User as UserIcon, X } from 'lucide-react';
import { useState } from 'react';
import { api, ApiError } from '../services/api';
import type { LanguageCode, User } from '../types';
import { BrandLogo } from './BrandLogo';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  language: LanguageCode;
  registrationEnabled: boolean;
  onSuccess: (user: User) => void;
}

export function AuthModal({
  open,
  onClose,
  language,
  registrationEnabled,
  onSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user =
        mode === 'register'
          ? await api.register({ name: name.trim(), email: email.trim(), password, language })
          : await api.login({ email: email.trim(), password });
      onSuccess(user);
      setPassword('');
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to reach server. Make sure the Cloudflare Worker API is running.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div
        className="relative w-full max-w-md rounded-3xl border p-6 shadow-2xl animate-fade-up"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 rounded-lg p-1.5 hover:bg-white/10 cursor-pointer"
          style={{ color: 'var(--text-muted)' }}
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex flex-col items-center text-center">
          <BrandLogo size={48} />
          <h2 className="mt-3 text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
            {mode === 'login' ? 'Sign in to REHAN AI' : 'Create REHAN AI Account'}
          </h2>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            Secure Cloudflare D1 account with cross-device chat history.
          </p>
        </div>

        <div
          className="mt-5 grid grid-cols-2 rounded-xl p-1"
          style={{ background: 'var(--bg-surface-2)' }}
        >
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
              mode === 'login' ? 'accent-gradient text-white shadow' : ''
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            disabled={!registrationEnabled}
            className={`rounded-lg py-2 text-xs font-semibold transition cursor-pointer disabled:opacity-40 ${
              mode === 'register' ? 'accent-gradient text-white shadow' : ''
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={submit} className="mt-4 space-y-3">
          {mode === 'register' && (
            <div>
              <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Full Name
              </label>
              <div
                className="flex items-center gap-2 rounded-xl border px-3 py-2.5"
                style={{ background: 'var(--bg-input)', borderColor: 'var(--border)' }}
              >
                <UserIcon className="h-4 w-4 opacity-60" />
                <input
                  required
                  minLength={2}
                  maxLength={60}
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Rehan Khan"
                  className="w-full bg-transparent text-sm outline-none"
                  style={{ color: 'var(--text-primary)' }}
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Email
            </label>
            <div
              className="flex items-center gap-2 rounded-xl border px-3 py-2.5"
              style={{ background: 'var(--bg-input)', borderColor: 'var(--border)' }}
            >
              <Mail className="h-4 w-4 opacity-60" />
              <input
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full bg-transparent text-sm outline-none"
                style={{ color: 'var(--text-primary)' }}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Password {mode === 'register' && <span className="opacity-60">(min 8 chars)</span>}
            </label>
            <div
              className="flex items-center gap-2 rounded-xl border px-3 py-2.5"
              style={{ background: 'var(--bg-input)', borderColor: 'var(--border)' }}
            >
              <Lock className="h-4 w-4 opacity-60" />
              <input
                required
                minLength={mode === 'register' ? 8 : 1}
                type="password"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-transparent text-sm outline-none"
                style={{ color: 'var(--text-primary)' }}
              />
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="accent-gradient mt-2 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white shadow-lg transition hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <p className="mt-4 text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>
          Passwords are hashed with PBKDF2-SHA256 (100k iterations) server-side. No API keys are ever stored in your browser.
        </p>
      </div>
    </div>
  );
}
