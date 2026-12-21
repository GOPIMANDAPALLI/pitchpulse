import { useEffect, useMemo, useState } from 'react';
import { AdminDashboardPage } from './components/AdminDashboardPage';
import { AdminLoginPage } from './components/AdminLoginPage';
import { AskPanel } from './components/AskPanel';
import { AuthModal } from './components/AuthModal';
import { BallPill } from './components/BallPill';
import { ChatPanel } from './components/ChatPanel';
import { OverReplayPanel } from './components/OverReplayPanel';
import { PredictionPanel } from './components/PredictionPanel';
import { ScoreboardHero } from './components/ScoreboardHero';
import { WelcomePage } from './components/WelcomePage';
import { useMatchSocket } from './hooks/useMatchSocket';
import type { User } from './types';

type Tab = 'live' | 'predict' | 'chat' | 'ask';

const AUTH_STORAGE_KEY = 'pitchpulse_auth_v1';

function loadStoredAuth(): { token: string | null; user: User | null } {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return { token: null, user: null };
    return JSON.parse(raw) as { token: string | null; user: User | null };
  } catch {
    return { token: null, user: null };
  }
}

export function App() {
  const initialAuth = useMemo(() => loadStoredAuth(), []);
  const [token, setToken] = useState<string | null>(initialAuth.token);
  const [user, setUser] = useState<User | null>(initialAuth.user);
  const [pathname, setPathname] = useState<string>(() => window.location.pathname || '/');

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname || '/');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  function navigate(path: string) {
    if (window.location.pathname !== path) {
      window.history.pushState(null, '', path);
    }
    setPathname(path);
    window.scrollTo({ top: 0 });
  }

  // Signed-in users opening `/` go directly to `/match/demo`
  useEffect(() => {
    if (pathname === '/' && user && token) {
      window.history.replaceState(null, '', '/match/demo');
      setPathname('/match/demo');
    }
  }, [pathname, user, token]);

  function handleAuthenticated(newToken: string, newUser: User) {
    setToken(newToken);
    setUser(newUser);
    try {
      localStorage.setItem(
        AUTH_STORAGE_KEY,
        JSON.stringify({ token: newToken, user: newUser }),
      );
    } catch {
      // Ignore storage errors
    }
  }

  function handleLogout() {
    setToken(null);
    setUser(null);
    localStorage.removeItem(AUTH_STORAGE_KEY);
    navigate('/');
  }

  if (pathname === '/' && (!user || !token)) {
    return <WelcomePage onAuthenticated={handleAuthenticated} onNavigate={navigate} />;
  }

  if (pathname === '/admin/login') {
    if (user?.role === 'admin' && token) {
      return (
        <AdminDashboardPage
          user={user}
          token={token}
          onNavigate={navigate}
          onLogout={handleLogout}
        />
      );
    }
    return <AdminLoginPage onAuthenticated={handleAuthenticated} onNavigate={navigate} />;
  }

  if (pathname === '/admin') {
    return (
      <AdminDashboardPage
        user={user}
        token={token}
        onNavigate={navigate}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <MatchCentreView
      token={token}
      user={user}
      onAuthenticated={handleAuthenticated}
      onLogout={handleLogout}
      onNavigate={navigate}
    />
  );
}

interface MatchCentreViewProps {
  token: string | null;
  user: User | null;
  onAuthenticated: (token: string, user: User) => void;
  onLogout: () => void;
  onNavigate: (path: string) => void;
}

function MatchCentreView({
  token,
  user,
  onAuthenticated,
  onLogout,
  onNavigate,
}: MatchCentreViewProps) {
  const [authOpen, setAuthOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('live');
  const [replayOver, setReplayOver] = useState<number | null>(null);

  const {
    match,
    balls,
    standings,
    chatMessages,
    highlights,
    connectionState,
    reaction,
    caughtUpNotice,
    offlineSavedAt,
    loading,
    error,
  } = useMatchSocket('demo');

  const currentInningsBalls = useMemo(() => {
    if (!match) return [];
    return balls.filter(
      (b) => b.game_id === match.game_id && b.innings === match.innings,
    );
  }, [balls, match]);

  const currentGameHighlights = useMemo(() => {
    if (!match) return [];
    return highlights.filter((h) => h.game_id === match.game_id);
  }, [highlights, match]);

  const currentOverNum = match ? Math.floor(match.legal_balls / 6) + 1 : 1;

  const currentOverBalls = useMemo(
    () => currentInningsBalls.filter((b) => b.over === currentOverNum),
    [currentInningsBalls, currentOverNum],
  );

  const latestBall =
    currentInningsBalls.length > 0
      ? currentInningsBalls[currentInningsBalls.length - 1]
      : balls.length > 0
        ? balls[balls.length - 1]
        : null;

  const reversedFeed = useMemo(
    () => [...currentInningsBalls].reverse().slice(0, 24),
    [currentInningsBalls],
  );

  const connectionLabel =
    connectionState === 'live'
      ? 'LIVE'
      : connectionState === 'reconnecting'
        ? 'Reconnecting'
        : connectionState === 'offline'
          ? 'Offline'
          : 'Connecting';

  return (
    <div>
      <header className="app-header">
        <div className="header-inner">
          <div className="brand">
            <span className="brand-mark">
              <span className="brand-dot" aria-hidden="true" />
              PitchPulse
            </span>
            <span className="brand-tagline">Feel every ball.</span>
          </div>

          <div className="header-actions">
            <span className={`status-pill ${connectionState}`} role="status">
              <span className="status-dot" aria-hidden="true" />
              {connectionLabel}
            </span>

            {user?.role === 'admin' ? (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onNavigate('/admin')}
              >
                Admin Panel
              </button>
            ) : null}

            {user ? (
              <button type="button" className="btn btn-sm" onClick={onLogout}>
                {user.name} · Sign out
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => onNavigate('/')}
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="page-shell">
        {loading && !match ? (
          <div className="card">Loading live night-match broadcast...</div>
        ) : error && !match ? (
          <div className="error-banner" role="alert">
            {error}
          </div>
        ) : match ? (
          <>
            <ScoreboardHero
              match={match}
              latestBall={latestBall}
              currentOverBalls={currentOverBalls}
              reaction={reaction}
              connectionState={connectionState}
              caughtUpNotice={caughtUpNotice}
              offlineSavedAt={offlineSavedAt}
            />

            <div className="content-grid">
              {/* Primary Live Column: Latest Delivery + Ball-by-Ball Feed */}
              <div className="stack-col">
                <section className="card latest-ball-card" aria-label="Latest Delivery">
                  <div className="card-title-row" style={{ marginBottom: '0.45rem' }}>
                    <h2 className="card-title">Latest Delivery</h2>
                    {latestBall ? (
                      <span className="muted-text" style={{ fontVariantNumeric: 'tabular-nums' }}>
                        Over {latestBall.over - 1}.{latestBall.ball_in_over} · {latestBall.factual_label}
                      </span>
                    ) : null}
                  </div>
                  {latestBall ? (
                    <>
                      <div className="latest-ball-headline">
                        <BallPill ball={latestBall} />
                        <strong>
                          {latestBall.bowler} to {latestBall.batter}
                        </strong>
                      </div>
                      <p className="latest-commentary">
                        {latestBall.commentary ||
                          `${latestBall.batter} faces ${latestBall.bowler} — ${latestBall.factual_label}.`}
                      </p>
                    </>
                  ) : (
                    <p className="muted-text" style={{ margin: 0 }}>
                      Waiting for next delivery...
                    </p>
                  )}
                </section>

                <section className="card" aria-label="Ball-by-ball commentary feed">
                  <div className="card-title-row">
                    <h2 className="card-title">Ball-by-Ball Feed</h2>
                    <span className="muted-text">
                      Innings {match.innings} · {match.batting_team} batting
                    </span>
                  </div>
                  <div className="ball-feed-list">
                    {reversedFeed.length === 0 ? (
                      <p className="muted-text" style={{ margin: 0 }}>
                        First delivery coming up...
                      </p>
                    ) : (
                      reversedFeed.map((b) => (
                        <div key={b.seq} className="ball-feed-item">
                          <div
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              gap: '0.2rem',
                            }}
                          >
                            <BallPill ball={b} />
                            <span className="ball-over-tag">
                              {b.over - 1}.{b.ball_in_over}
                            </span>
                          </div>
                          <div>
                            <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                              {b.bowler} to {b.batter}{' '}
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

              {/* Active Match Panel: Live (default), Predict, Chat, Ask */}
              <div className="stack-col">
                <nav className="nav-tabs" role="tablist" aria-label="Match Centre Sections">
                  {(['live', 'predict', 'chat', 'ask'] as Tab[]).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === tab}
                      className="nav-tab-btn"
                      onClick={() => setActiveTab(tab)}
                    >
                      {tab === 'live'
                        ? 'Live'
                        : tab === 'predict'
                          ? 'Predict'
                          : tab === 'chat'
                            ? 'Chat'
                            : 'Ask'}
                    </button>
                  ))}
                </nav>

                {activeTab === 'live' ? (
                  <div className="stack-col">
                    <section className="card" aria-label="Match Details">
                      <div className="card-title-row">
                        <h2 className="card-title">Match Details</h2>
                        <span className="muted-text">Demo ID: {match.id}</span>
                      </div>
                      <div className="details-grid">
                        <div className="detail-tile">
                          <span className="metric-label">Teams</span>
                          <strong>
                            {match.team_a_short} vs {match.team_b_short}
                          </strong>
                        </div>
                        <div className="detail-tile">
                          <span className="metric-label">Game / Seq</span>
                          <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                            Game #{match.game_number} · Seq #{match.seq}
                          </strong>
                        </div>
                        <div className="detail-tile">
                          <span className="metric-label">Crease</span>
                          <strong>
                            {latestBall ? `${latestBall.batter} & ${latestBall.non_striker}` : 'Opening pair'}
                          </strong>
                        </div>
                        <div className="detail-tile">
                          <span className="metric-label">Bowler</span>
                          <strong>{latestBall ? latestBall.bowler : 'Opening spell'}</strong>
                        </div>
                      </div>
                    </section>

                    <PredictionPanel
                      match={match}
                      balls={balls}
                      standings={standings}
                      user={user}
                      token={token}
                      onOpenAuth={() => setAuthOpen(true)}
                    />
                  </div>
                ) : null}

                {activeTab === 'predict' ? (
                  <PredictionPanel
                    match={match}
                    balls={balls}
                    standings={standings}
                    user={user}
                    token={token}
                    onOpenAuth={() => setAuthOpen(true)}
                  />
                ) : null}

                {activeTab === 'chat' ? (
                  <ChatPanel
                    matchId={match.id}
                    messages={chatMessages}
                    user={user}
                    token={token}
                    onOpenAuth={() => setAuthOpen(true)}
                  />
                ) : null}

                {activeTab === 'ask' ? (
                  <AskPanel
                    matchId={match.id}
                    onJumpToOver={(over) => {
                      setReplayOver(over);
                    }}
                  />
                ) : null}
              </div>
            </div>

            {/* Secondary Content After Live: Over Replay & Innings Highlights */}
            <div className="secondary-grid">
              <OverReplayPanel
                balls={balls}
                currentGameId={match.game_id}
                currentInnings={match.innings}
                selectedOver={replayOver}
                onSelectOver={setReplayOver}
              />

              {currentGameHighlights.length > 0 ? (
                <section className="card" aria-label="AI Innings Highlights">
                  <div className="card-title-row">
                    <h2 className="card-title">Innings Highlights</h2>
                    <span className="muted-text">Innings {currentGameHighlights[currentGameHighlights.length - 1].innings}</span>
                  </div>
                  <div style={{ display: 'grid', gap: '0.5rem' }}>
                    {currentGameHighlights[currentGameHighlights.length - 1].highlights.map((hl, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '0.75rem',
                          padding: '0.55rem 0.7rem',
                          borderRadius: '8px',
                          background: 'rgba(8, 11, 16, 0.55)',
                        }}
                      >
                        <div>
                          <strong style={{ color: 'var(--accent-gold)', fontSize: '0.82rem' }}>
                            {hl.title}:{' '}
                          </strong>
                          <span style={{ fontSize: '0.86rem' }}>{hl.detail}</span>
                        </div>
                        {hl.over ? (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => setReplayOver(hl.over)}
                          >
                            Over {hl.over}
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
          </>
        ) : null}
      </main>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={onAuthenticated}
      />
    </div>
  );
}
