import { FormEvent, useState } from 'react';
import { api, ApiError } from '../api';
import type { User } from '../types';

interface AdminLoginPageProps {
  onAuthenticated: (token: string, user: User) => void;
  onNavigate: (path: string) => void;
}

export function AdminLoginPage({ onAuthenticated, onNavigate }: AdminLoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid admin email.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.login(trimmedEmail, password);
      if (res.user.role !== 'admin') {
        setError('Access denied: admin privileges are required for this portal.');
        return;
      }
      onAuthenticated(res.token, res.user);
      onNavigate('/admin');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Admin sign-in failed.');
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
            <span className="brand-mark" style={{ fontSize: '1.75rem' }}>
              <span className="brand-dot" aria-hidden="true" />
              PitchPulse Admin
            </span>
            <p className="brand-tagline" style={{ margin: '0.25rem 0 0' }}>
              Match control &amp; simulator operations
            </p>
          </div>

          <form onSubmit={handleSubmit} className="stack-col" style={{ gap: '0.85rem' }} noValidate>
            <div>
              <label htmlFor="admin-email" className="field-label">
                Admin Email
              </label>
              <input
                id="admin-email"
                className="input"
                type="email"
                autoComplete="email"
                required
                placeholder="admin@pitchpulse.live"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="admin-password" className="field-label">
                Password
              </label>
              <div className="password-field-wrap">
                <input
                  id="admin-password"
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  placeholder="Enter admin password"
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
              {loading ? 'Verifying...' : 'Sign in as Admin'}
            </button>
          </form>

          <div className="welcome-links">
            <a
              href="/"
              className="welcome-link muted"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/');
              }}
            >
              Back to welcome
            </a>
            <span className="muted-text" aria-hidden="true">·</span>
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
          </div>
        </div>
      </main>
    </div>
  );
}
