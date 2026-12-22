import { useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import type { LeaderboardEntry, MatchSnapshot, PredictionRecord, User } from '../types';

interface AccountPageProps {
  user: User | null;
  token: string | null;
  onNavigate: (path: string) => void;
  onLogout: () => void;
}

export function AccountPage({
  user,
  token,
  onNavigate,
  onLogout,
}: AccountPageProps) {
  const [match, setMatch] = useState<MatchSnapshot | null>(null);
  const [standings, setStandings] = useState<LeaderboardEntry[]>([]);
  const [predictions, setPredictions] = useState<PredictionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !token) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    Promise.all([
      api.getMatchDetail('demo'),
      api.getLeaderboard('demo'),
      api.getMyPredictions('demo', token),
    ])
      .then(([matchRes, lbRes, predRes]) => {
        if (cancelled) return;
        setMatch(matchRes.match);
        setStandings(lbRes.standings);
        setPredictions(predRes.predictions);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Failed to load account details.');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, token]);

  const myStanding = user ? standings.find((s) => s.user_id === user.id) : null;

  return (
    <div className="pp-home-page">
      <div className="pp-full-stadium-bg" aria-hidden="true" />
      <div className="pp-full-stadium-scrim" aria-hidden="true" />

      <header className="pp-stage-header">
        <div className="pp-stage-header-top">
          <div className="pp-brand-group">
            <a
              href="/home"
              className="pp-brand-logo-link"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/home');
              }}
            >
              <svg className="pp-logo-pulse-icon" viewBox="0 0 28 20" aria-hidden="true">
                <polyline
                  points="1,12 7,12 10,3 14,18 18,2 21,12 27,12"
                  fill="none"
                  stroke="#D2FF24"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="pp-brand-title">Pitch Pulse</span>
            </a>
            <span className="pp-brand-tagline">Feel every ball.</span>
          </div>

          <div className="pp-stage-header-controls">
            <button
              type="button"
              className="pp-btn-outline-sm"
              onClick={() => onNavigate('/home')}
            >
              Home
            </button>
            <button
              type="button"
              className="pp-btn-outline-sm"
              onClick={() => onNavigate('/match/demo')}
            >
              Live Match
            </button>
            {user?.role === 'admin' ? (
              <button
                type="button"
                className="pp-btn-outline-sm"
                onClick={() => onNavigate('/admin')}
              >
                Admin
              </button>
            ) : null}
            {user ? (
              <button type="button" className="pp-btn-outline-sm" onClick={onLogout}>
                Sign out
              </button>
            ) : (
              <button type="button" className="pp-btn-outline-sm" onClick={() => onNavigate('/')}>
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="pp-home-main">
        {!user || !token ? (
          <div className="pp-home-card">
            <h1 className="pp-home-title" style={{ marginBottom: '0.5rem' }}>My Account</h1>
            <p className="muted-text" style={{ marginBottom: '1rem' }}>
              Sign in to view your rank, points, and prediction history.
            </p>
            <button type="button" className="pp-btn-lime" onClick={() => onNavigate('/')}>
              Go to Sign in
            </button>
          </div>
        ) : (
          <div className="pp-home-grid">
            <section className="pp-home-card" aria-label="Account Profile">
              <div className="pp-home-card-header">
                <h1 className="pp-home-title" style={{ margin: 0 }}>My Account</h1>
                <span className="pp-role-pill">{user.role.toUpperCase()}</span>
              </div>

              <div className="pp-account-meta">
                <div className="crease-row">
                  <span className="muted-text">Name</span>
                  <strong>{user.name}</strong>
                </div>
                <div className="crease-row">
                  <span className="muted-text">Email</span>
                  <strong>{user.email}</strong>
                </div>
                <div className="crease-row">
                  <span className="muted-text">Role</span>
                  <strong>{user.role}</strong>
                </div>
                <div className="crease-row">
                  <span className="muted-text">Current Rank</span>
                  <strong style={{ color: 'var(--lime)' }}>
                    {myStanding ? `#${myStanding.rank}` : 'Unranked'}
                  </strong>
                </div>
                <div className="crease-row">
                  <span className="muted-text">Total Points (Current Game)</span>
                  <strong style={{ color: 'var(--lime)' }}>
                    {myStanding ? `${myStanding.points} pts` : '0 pts'}
                  </strong>
                </div>
              </div>
            </section>

            <section className="pp-home-card" aria-label="Prediction History">
              <div className="pp-home-card-header">
                <h2 className="card-title" style={{ margin: 0 }}>
                  Prediction History (Current Game #{match?.game_id ?? '—'})
                </h2>
                <span className="muted-text">Scoped to active game</span>
              </div>

              {loading ? (
                <p className="muted-text">Loading prediction history...</p>
              ) : error ? (
                <div className="pp-error-box" role="alert">{error}</div>
              ) : predictions.length === 0 ? (
                <p className="muted-text" style={{ margin: '0.5rem 0 0' }}>
                  No predictions submitted yet in the current game. Open Predict in the Live Match Centre to make a pick.
                </p>
              ) : (
                <div className="pp-history-table-wrap">
                  <table className="pp-history-table">
                    <thead>
                      <tr>
                        <th>Innings</th>
                        <th>Over</th>
                        <th>Bucket</th>
                        <th>Actual Runs</th>
                        <th>Status</th>
                        <th>Points</th>
                      </tr>
                    </thead>
                    <tbody>
                      {predictions.map((p) => (
                        <tr key={p.id}>
                          <td>Inn {p.innings}</td>
                          <td>Over {p.over}</td>
                          <td><strong>{p.bucket}</strong></td>
                          <td>{p.actual_runs !== null ? p.actual_runs : '—'}</td>
                          <td>{p.is_scored ? 'Scored' : 'Pending'}</td>
                          <td style={{ color: (p.points ?? 0) > 0 ? 'var(--lime)' : 'inherit' }}>
                            <strong>{p.points !== null ? p.points : '—'}</strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
