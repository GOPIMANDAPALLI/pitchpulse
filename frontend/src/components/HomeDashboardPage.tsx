import { useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import type { MatchSnapshot, User } from '../types';

interface HomeDashboardPageProps {
  user: User | null;
  onNavigate: (path: string) => void;
  onLogout: () => void;
}

export function HomeDashboardPage({
  user,
  onNavigate,
  onLogout,
}: HomeDashboardPageProps) {
  const [matches, setMatches] = useState<MatchSnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getMatches()
      .then((res) => {
        if (!cancelled) {
          setMatches(res.matches);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Failed to load matches.');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const demoMatch = matches.find((m) => m.id === 'demo') || matches[0] || null;
  const recentResults = matches.filter((m) => Boolean(m.result_text && m.result_text.trim()));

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
              onClick={() => onNavigate('/match/demo')}
            >
              Live Match
            </button>
            {user ? (
              <button
                type="button"
                className="pp-btn-outline-sm"
                onClick={() => onNavigate('/account')}
              >
                My Account
              </button>
            ) : null}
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
        <div className="pp-home-hero-intro">
          <h1 className="pp-home-title">
            {user ? `Welcome back, ${user.name}` : 'Match Centre Home'}
          </h1>
          <p className="muted-text" style={{ margin: 0 }}>
            Live broadcast status, score snapshot, and stored match results.
          </p>
        </div>

        {loading ? (
          <div className="pp-home-card">Loading live match dashboard...</div>
        ) : error ? (
          <div className="pp-home-card">
            <div className="pp-error-box" role="alert">{error}</div>
          </div>
        ) : (
          <div className="pp-home-grid">
            <section className="pp-home-card" aria-label="Live Demo Match">
              <div className="pp-home-card-header">
                <span className="pp-live-pill">
                  <span className="pp-live-dot" aria-hidden="true" />
                  {demoMatch?.status?.toUpperCase() || 'LIVE'} · MATCH {demoMatch?.id || 'demo'}
                </span>
                <span className="muted-text">
                  Game #{demoMatch?.game_id ?? '—'} · Innings {demoMatch?.innings ?? 1}
                </span>
              </div>

              {demoMatch ? (
                <>
                  <div className="pp-home-matchup">
                    <div className="pp-stage-team">
                      <div className="pp-shield-crest" aria-hidden="true">M</div>
                      <div className="pp-stage-team-name">
                        <span>{demoMatch.team_a}</span>
                        <span className="muted-text">{demoMatch.team_a_short}</span>
                      </div>
                    </div>

                    <div className="pp-home-score-box">
                      <div className="pp-home-score-digits">
                        {demoMatch.runs}/{demoMatch.wickets}
                      </div>
                      <div className="muted-text">
                        {demoMatch.overs} ov · CRR {demoMatch.run_rate.toFixed(2)}
                      </div>
                    </div>

                    <div className="pp-stage-team">
                      <div className="pp-shield-crest is-lime" aria-hidden="true">S</div>
                      <div className="pp-stage-team-name">
                        <span>{demoMatch.team_b}</span>
                        <span className="muted-text">{demoMatch.team_b_short}</span>
                      </div>
                    </div>
                  </div>

                  <p className="muted-text" style={{ margin: '0.5rem 0 1rem' }}>
                    {demoMatch.batting_team} batting
                    {demoMatch.innings === 2 && demoMatch.target !== null
                      ? ` · Target ${demoMatch.target}`
                      : ''}
                  </p>

                  <button
                    type="button"
                    className="pp-btn-lime"
                    onClick={() => onNavigate('/match/demo')}
                  >
                    View Live Match
                  </button>
                </>
              ) : (
                <p className="muted-text">No active match found.</p>
              )}
            </section>

            <section className="pp-home-card" aria-label="Recent Results">
              <div className="pp-home-card-header">
                <h2 className="card-title" style={{ margin: 0 }}>Recent Results</h2>
                <span className="muted-text">Stored backend results</span>
              </div>

              {recentResults.length === 0 ? (
                <p className="muted-text" style={{ margin: '0.5rem 0 0' }}>
                  No completed match results stored yet. Results appear here after a simulated game completes.
                </p>
              ) : (
                <div className="pp-results-list">
                  {recentResults.map((m) => (
                    <div key={m.id} className="pp-result-row">
                      <div>
                        <strong>
                          {m.team_a} vs {m.team_b}
                        </strong>
                        <div className="muted-text">{m.result_text}</div>
                      </div>
                      <button
                        type="button"
                        className="pp-btn-outline-sm"
                        onClick={() => onNavigate(`/match/${m.id}`)}
                      >
                        Open
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
