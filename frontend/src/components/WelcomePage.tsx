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
    <div className="pp-welcome-page">
      <div className="pp-stadium-bg" aria-hidden="true" />
      <div className="pp-welcome-scrim" aria-hidden="true" />

      <main className="pp-welcome-wrap">
        <div className="pp-welcome-card">
          <div className="pp-welcome-brand">
            <svg className="pp-pulse-svg" viewBox="0 0 180 22" aria-hidden="true">
              <line x1="0" y1="13" x2="64" y2="13" stroke="rgba(210,255,36,0.45)" strokeWidth="1.5" />
              <polyline
                points="64,13 74,13 80,4 87,20 94,2 100,16 105,13 116,13"
                fill="none"
                stroke="#D2FF24"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <line x1="116" y1="13" x2="180" y2="13" stroke="rgba(210,255,36,0.45)" strokeWidth="1.5" />
            </svg>
            <div className="pp-wordmark-xl">
              <span className="pp-word-white">PITCH</span>
              <span className="pp-word-lime">PULSE</span>
            </div>
            <p className="pp-welcome-tagline">FEEL EVERY BALL.</p>
          </div>

          <div className="pp-auth-tabs" role="tablist" aria-label="Authentication Mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`pp-auth-tab ${mode === 'login' ? 'is-active' : ''}`}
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
              className={`pp-auth-tab ${mode === 'signup' ? 'is-active' : ''}`}
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="pp-welcome-form" noValidate>
            {mode === 'signup' ? (
              <div className="pp-input-row">
                <label htmlFor="welcome-name" className="sr-only">
                  Name
                </label>
                <span className="pp-input-icon" aria-hidden="true">👤</span>
                <input
                  id="welcome-name"
                  className="pp-input-clean"
                  type="text"
                  autoComplete="name"
                  required
                  placeholder="Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            ) : null}

            <div className="pp-input-row">
              <label htmlFor="welcome-email" className="sr-only">
                Email
              </label>
              <span className="pp-input-icon" aria-hidden="true">✉</span>
              <input
                id="welcome-email"
                className="pp-input-clean"
                type="email"
                autoComplete="email"
                required
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="pp-input-row">
              <label htmlFor="welcome-password" className="sr-only">
                Password
              </label>
              <span className="pp-input-icon" aria-hidden="true">🔒</span>
              <input
                id="welcome-password"
                className="pp-input-clean"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                required
                minLength={6}
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="pp-eye-btn"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>

            {mode === 'signup' ? (
              <div className="pp-input-row">
                <label htmlFor="welcome-confirm-password" className="sr-only">
                  Confirm password
                </label>
                <span className="pp-input-icon" aria-hidden="true">🔒</span>
                <input
                  id="welcome-confirm-password"
                  className="pp-input-clean"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={6}
                  placeholder="Confirm password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>
            ) : null}

            {error ? (
              <div className="pp-error-box" role="alert">
                {error}
              </div>
            ) : null}

            <button
              type="submit"
              className="pp-lime-cta"
              disabled={loading}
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

          <div className="pp-welcome-footer">
            <a
              href="/match/demo"
              className="pp-footer-link"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/match/demo');
              }}
            >
              ▶ Watch as guest
            </a>
            <span className="pp-footer-sep" aria-hidden="true">|</span>
            <a
              href="/admin/login"
              className="pp-footer-link"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/admin/login');
              }}
            >
              ⚙ Admin login
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
