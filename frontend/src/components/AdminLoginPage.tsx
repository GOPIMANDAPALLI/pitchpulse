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
    <div className="pp-welcome-page">
      <div className="pp-stadium-bg" aria-hidden="true" />
      <div className="pp-welcome-scrim" aria-hidden="true" />

      <main className="pp-welcome-wrap">
        <div className="pp-welcome-card">
          <div className="pp-welcome-brand">
            <div className="pp-wordmark-xl" style={{ fontSize: '1.85rem' }}>
              <span className="pp-word-white">PITCH</span>
              <span className="pp-word-lime">PULSE</span>
            </div>
            <p className="pp-welcome-tagline">ADMIN PORTAL · SIGN IN</p>
          </div>

          <form onSubmit={handleSubmit} className="pp-welcome-form" noValidate>
            <div className="pp-input-row">
              <label htmlFor="admin-email" className="sr-only">
                Admin Email
              </label>
              <span className="pp-input-icon" aria-hidden="true">✉</span>
              <input
                id="admin-email"
                className="pp-input-clean"
                type="email"
                autoComplete="email"
                required
                placeholder="Admin Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="pp-input-row">
              <label htmlFor="admin-password" className="sr-only">
                Password
              </label>
              <span className="pp-input-icon" aria-hidden="true">🔒</span>
              <input
                id="admin-password"
                className="pp-input-clean"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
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

            {error ? (
              <div className="pp-error-box" role="alert">
                {error}
              </div>
            ) : null}

            <button type="submit" className="pp-lime-cta" disabled={loading}>
              {loading ? 'Verifying...' : 'Sign in as Admin'}
            </button>
          </form>

          <div className="pp-welcome-footer">
            <a
              href="/"
              className="pp-footer-link"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/');
              }}
            >
              Back to welcome
            </a>
            <span className="pp-footer-sep" aria-hidden="true">|</span>
            <a
              href="/match/demo"
              className="pp-footer-link"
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
