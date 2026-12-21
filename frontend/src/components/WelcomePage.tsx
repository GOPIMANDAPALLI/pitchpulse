import { FormEvent, useState } from 'react';
import { api, ApiError } from '../api';
import type { User } from '../types';

interface WelcomePageProps {
  onAuthenticated: (token: string, user: User) => void;
  onNavigate: (path: string) => void;
}

export function WelcomePage({ onAuthenticated, onNavigate }: WelcomePageProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    if (mode === 'signup') {
      if (!name.trim()) {
        setError('Please enter your name.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await api.login(trimmedEmail, password)
          : await api.signup(trimmedEmail, password, name.trim());
      onAuthenticated(res.token, res.user);
      onNavigate('/match/demo');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="welcome-page">
      <div className="welcome-bg" aria-hidden="true" />
      <div className="welcome-scrim" aria-hidden="true" />

      <main className="welcome-container">
        <div className="welcome-card">
          <div className="welcome-brand">
            <span className="brand-mark" style={{ fontSize: '2rem' }}>
              <span className="brand-dot" aria-hidden="true" />
              PitchPulse
            </span>
            <p className="brand-tagline" style={{ margin: '0.25rem 0 0', fontSize: '0.92rem' }}>
              Feel every ball.
            </p>
          </div>

          <div className="nav-tabs welcome-tabs" role="tablist" aria-label="Authentication Mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className="nav-tab-btn"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
            >
              Log in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className="nav-tab-btn"
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="stack-col" style={{ gap: '0.85rem' }} noValidate>
            {mode === 'signup' ? (
              <div>
                <label htmlFor="welcome-name" className="field-label">
                  Name
                </label>
                <input
                  id="welcome-name"
                  className="input"
                  type="text"
                  autoComplete="name"
                  required
                  placeholder="Your display name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            ) : null}

            <div>
              <label htmlFor="welcome-email" className="field-label">
                Email
              </label>
              <input
                id="welcome-email"
                className="input"
                type="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="welcome-password" className="field-label">
                Password
              </label>
              <div className="password-field-wrap">
                <input
                  id="welcome-password"
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  minLength={6}
                  placeholder="Enter password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-sm password-toggle-btn"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            {mode === 'signup' ? (
              <div>
                <label htmlFor="welcome-confirm-password" className="field-label">
                  Confirm password
                </label>
                <input
                  id="welcome-confirm-password"
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={6}
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>
            ) : null}

            {error ? (
              <div className="error-banner" role="alert">
                {error}
              </div>
            ) : null}

            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading}
              style={{ width: '100%', padding: '0.68rem 1rem' }}
            >
              {loading
                ? mode === 'login'
                  ? 'Logging in...'
                  : 'Creating account...'
                : mode === 'login'
                  ? 'Log in'
                  : 'Create account'}
            </button>
          </form>

          <div className="welcome-links">
            <a
              href="/match/demo"
              className="welcome-link"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/match/demo');
              }}
            >
              Watch as guest
            </a>
            <span className="muted-text" aria-hidden="true">·</span>
            <a
              href="/admin/login"
              className="welcome-link muted"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/admin/login');
              }}
            >
              Admin login
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
