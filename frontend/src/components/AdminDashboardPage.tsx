import { useState } from 'react';
import { api, ApiError } from '../api';
import { useMatchSocket } from '../hooks/useMatchSocket';
import type { User } from '../types';
import { BallPill } from './BallPill';

interface AdminDashboardPageProps {
  user: User | null;
  token: string | null;
  onNavigate: (path: string) => void;
  onLogout: () => void;
}

export function AdminDashboardPage({
  user,
  token,
  onNavigate,
  onLogout,
}: AdminDashboardPageProps) {
  const { match, balls, connectionState, loading, error } = useMatchSocket('demo');
  const [simulating, setSimulating] = useState(false);
  const [simFeedback, setSimFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  if (!user || !token) {
    return (
      <div className="welcome-page">
        <div className="welcome-bg" aria-hidden="true" />
        <div className="welcome-scrim" aria-hidden="true" />
        <main className="welcome-container">
          <div className="welcome-card">
            <h1 className="card-title" style={{ fontSize: '1.2rem' }}>Admin Sign-In Required</h1>
            <p className="muted-text">Please sign in with an administrator account to access this dashboard.</p>
            <button type="button" className="btn btn-primary" onClick={() => onNavigate('/admin/login')}>
              Go to Admin Login
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (user.role !== 'admin') {
    return (
      <div className="welcome-page">
        <div className="welcome-bg" aria-hidden="true" />
        <div className="welcome-scrim" aria-hidden="true" />
        <main className="welcome-container">
          <div className="welcome-card">
            <h1 className="card-title" style={{ fontSize: '1.2rem', color: '#fca5a5' }}>
              Access Denied (403)
            </h1>
            <p className="muted-text">
              Signed in as <strong>{user.email}</strong> (role: <code>{user.role}</code>). Administrator privileges are required to access <code>/admin</code>.
            </p>
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary" onClick={() => onNavigate('/match/demo')}>
                Back to Match Centre
              </button>
              <button type="button" className="btn" onClick={onLogout}>
                Sign out
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  async function handleSimulateNextBall() {
    if (!token || !match) return;
    setSimulating(true);
    setSimFeedback(null);
    try {
      const res = await api.adminSimulate(match.id, token);
      const b = res.ball;
      setSimFeedback({
        kind: 'ok',
        text: `Committed & broadcast Seq #${b.seq}: ${b.bowler} to ${b.batter} (${b.factual_label}) — ${b.score.runs}/${b.score.wickets} (${b.score.overs} ov).`,
      });
    } catch (err) {
      setSimFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to simulate delivery.',
      });
    } finally {
      setSimulating(false);
    }
  }

  const recentBalls = [...balls].reverse().slice(0, 10);

  return (
    <div>
      <header className="app-header">
        <div className="header-inner">
          <div className="brand">
            <span className="brand-mark">
              <span className="brand-dot" aria-hidden="true" />
              PitchPulse
            </span>
            <span className="brand-tagline">Admin Dashboard</span>
          </div>

          <div className="header-actions">
            <span className={`status-pill ${connectionState}`} role="status">
              <span className="status-dot" aria-hidden="true" />
              {connectionState === 'live' ? 'LIVE' : connectionState}
            </span>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('/match/demo')}>
              Match Centre
            </button>
            <button type="button" className="btn btn-sm" onClick={onLogout}>
              {user.name} · Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="page-shell">
        {loading && !match ? (
          <div className="card">Loading match telemetry...</div>
        ) : error && !match ? (
          <div className="error-banner" role="alert">{error}</div>
        ) : match ? (
          <div className="stack-col">
            <section className="card" aria-label="Simulator Controls">
              <div className="card-title-row">
                <div>
                  <h1 className="card-title" style={{ fontSize: '1.15rem' }}>
                    Live Simulator Control
                  </h1>
                  <span className="muted-text">{match.title}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={simulating}
                  onClick={() => void handleSimulateNextBall()}
                >
                  {simulating ? 'Simulating...' : 'Simulate next ball'}
                </button>
              </div>

              {simFeedback ? (
                <div
                  className={simFeedback.kind === 'err' ? 'error-banner' : 'caught-up-chip'}
                  role="status"
                  style={{ display: 'block', marginBottom: '0.85rem', borderRadius: '10px', padding: '0.6rem 0.85rem' }}
                >
                  {simFeedback.text}
                </div>
              ) : null}

              <div className="admin-metrics-grid">
                <div className="detail-tile">
                  <span className="metric-label">Match ID</span>
                  <strong>{match.id}</strong>
                </div>
                <div className="detail-tile">
                  <span className="metric-label">Simulator Status</span>
                  <strong style={{ color: '#86efac' }}>
                    {match.status === 'live' ? 'Running · Auto-Live' : match.status}
                  </strong>
                </div>
                <div className="detail-tile">
                  <span className="metric-label">Game &amp; Innings</span>
                  <strong>
                    Game #{match.game_number} · Innings {match.innings}
                  </strong>
                </div>
                <div className="detail-tile">
                  <span className="metric-label">Current Score</span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {match.batting_team} {match.runs}/{match.wickets} ({match.overs}/{match.overs_per_innings} ov)
                  </strong>
                </div>
                <div className="detail-tile">
                  <span className="metric-label">Latest Delivery Seq</span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>#{match.seq}</strong>
                </div>
              </div>
            </section>

            <section className="card" aria-label="Recent Deliveries">
              <div className="card-title-row">
                <h2 className="card-title">Recent Deliveries</h2>
                <span className="muted-text">Latest 10 committed balls</span>
              </div>
              <div className="ball-feed-list" style={{ maxHeight: 'none' }}>
                {recentBalls.length === 0 ? (
                  <p className="muted-text" style={{ margin: 0 }}>No deliveries recorded yet.</p>
                ) : (
                  recentBalls.map((b) => (
                    <div key={b.seq} className="ball-feed-item">
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }}>
                        <BallPill ball={b} />
                        <span className="ball-over-tag">#{b.seq}</span>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                          Ov {b.over - 1}.{b.ball_in_over} · {b.bowler} to {b.batter}{' '}
                          <span className="muted-text">· {b.factual_label}</span>
                        </div>
                        <p className="latest-commentary" style={{ marginTop: '0.15rem' }}>
                          {b.commentary || 'Generating broadcast commentary...'}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        ) : null}
      </main>
    </div>
  );
}
