import { useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { AdminDashboardPage } from './components/AdminDashboardPage';
import { AdminLoginPage } from './components/AdminLoginPage';
import { AskPanel } from './components/AskPanel';
import { AuthModal } from './components/AuthModal';
import { BallPill } from './components/BallPill';
import { ChaseAndCreasePanel } from './components/ChaseAndCreasePanel';
import { ChatPanel } from './components/ChatPanel';
import { FullScorecard } from './components/FullScorecard';
import { OverReplayPanel } from './components/OverReplayPanel';
import { PredictionPanel } from './components/PredictionPanel';
import { ScoreboardHero } from './components/ScoreboardHero';
import { WelcomePage } from './components/WelcomePage';
import { useMatchSocket } from './hooks/useMatchSocket';
import type { ScorecardData, User } from './types';

type Tab = 'live' | 'scorecard' | 'predict' | 'chat' | 'ask';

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
  const [scorecard, setScorecard] = useState<ScorecardData | null>(null);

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
    return balls
      .filter((b) => b.game_id === match.game_id && b.innings === match.innings)
      .sort((a, b) => a.seq - b.seq);
  }, [balls, match]);

  const completedOvers = useMemo(() => {
    const counts = new Map<number, number>();
    for (const b of currentInningsBalls) {
      if (b.is_legal) {
        counts.set(b.over, (counts.get(b.over) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .filter(([, legalCount]) => legalCount >= 6)
      .map(([overNum]) => overNum)
      .sort((a, b) => a - b);
  }, [currentInningsBalls]);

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
      : null;

  useEffect(() => {
    if (!match) return;
    let cancelled = false;
    api
      .getScorecard(match.id)
      .then((res) => {
        if (!cancelled) setScorecard(res.scorecard);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [match?.id, match?.seq, match?.game_id]);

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

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'live', label: 'Live' },
    { id: 'scorecard', label: 'Scorecard' },
    { id: 'predict', label: 'Predict' },
    { id: 'chat', label: 'Chat' },
    { id: 'ask', label: 'Ask' },
  ];

  return (
    <div>
      <header className="pro-header">
        <div className="pro-header-inner">
          <div className="brand">
            <span className="brand-mark">
              <span className="brand-dot" aria-hidden="true" />
              PitchPulse
            </span>
            <span className="brand-tagline">Feel every ball.</span>
          </div>

          <nav className="pro-nav-pills" role="tablist" aria-label="Match Centre Sections">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={activeTab === t.id}
                className="pro-nav-btn"
                onClick={() => setActiveTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </nav>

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

      <main>
        {loading && !match ? (
          <div className="pro-workspace">
            <div className="pro-panel-surface">Loading live night-match broadcast...</div>
          </div>
        ) : error && !match ? (
          <div className="pro-workspace">
            <div className="error-banner" role="alert">
              {error}
            </div>
          </div>
        ) : match ? (
          <>
            <ScoreboardHero
              match={match}
              latestBall={latestBall}
              currentOverBalls={currentOverBalls}
              scorecard={scorecard}
              reaction={reaction}
              connectionState={connectionState}
              caughtUpNotice={caughtUpNotice}
              offlineSavedAt={offlineSavedAt}
            />

            <div className="pro-workspace">
              {/* Left Column: Clean Commentary Stream + Over Replay */}
              <div className="stack-col">
                {latestBall ? (
                  <div className="pro-latest-spotlight" aria-label="Latest Ball">
                    <BallPill ball={latestBall} />
                    <div>
                      <div style={{ fontSize: '0.88rem', fontWeight: 700 }}>
                        {latestBall.bowler} to {latestBall.batter}{' '}
                        <span className="muted-text">
                          · Over {latestBall.over - 1}.{latestBall.ball_in_over} · {latestBall.factual_label}
                        </span>
                      </div>
                      <p className="latest-commentary">
                        {latestBall.commentary || `${latestBall.batter} faces ${latestBall.bowler}.`}
                      </p>
                    </div>
                  </div>
                ) : null}

                <div>
                  <div className="pro-section-header">
                    <h2 className="pro-section-title">Ball-by-Ball Commentary</h2>
                    {completedOvers.length > 0 ? (
                      <div className="pro-over-chips-inline">
                        {completedOvers.map((ov) => (
                          <button
                            key={ov}
                            type="button"
                            className={`btn-ghost-sm ${replayOver === ov ? 'is-active-lime' : ''}`}
                            onClick={() => setReplayOver(replayOver === ov ? null : ov)}
                          >
                            Replay Ov {ov}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="muted-text">Innings {match.innings}</span>
                    )}
                  </div>

                  {replayOver !== null ? (
                    <div style={{ marginBottom: '1rem' }}>
                      <OverReplayPanel
                        balls={balls}
                        currentGameId={match.game_id}
                        currentInnings={match.innings}
                        selectedOver={replayOver}
                        onSelectOver={setReplayOver}
                      />
                    </div>
                  ) : null}

                  <div className="pro-stream-list" aria-label="Ball-by-ball commentary feed">
                    {reversedFeed.length === 0 ? (
                      <p className="muted-text">First delivery coming up...</p>
                    ) : (
                      reversedFeed.map((b) => (
                        <div key={b.seq} className="pro-stream-row">
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }}>
                            <BallPill ball={b} />
                            <span className="ball-over-tag">
                              {b.over - 1}.{b.ball_in_over}
                            </span>
                          </div>
                          <div>
                            <div style={{ fontSize: '0.86rem', fontWeight: 600 }}>
                              {b.bowler} to {b.batter}{' '}
                              <span className="muted-text">· {b.factual_label}</span>
                            </div>
                            <p className="latest-commentary">
                              {b.commentary || 'Generating broadcast commentary...'}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Right Column: Active Broadcast Panel */}
              <div className="stack-col">
                {activeTab === 'live' ? (
                  <>
                    <ChaseAndCreasePanel
                      match={match}
                      latestBall={latestBall}
                      scorecard={scorecard}
                    />

                    <PredictionPanel
                      match={match}
                      balls={balls}
                      standings={standings}
                      user={user}
                      token={token}
                      onOpenAuth={() => setAuthOpen(true)}
                    />

                    {currentGameHighlights.length > 0 ? (
                      <section className="card" aria-label="Innings Highlights">
                        <div className="card-title-row">
                          <h2 className="card-title">Innings Highlights</h2>
                          <span className="muted-text">
                            Innings {currentGameHighlights[currentGameHighlights.length - 1].innings}
                          </span>
                        </div>
                        <div className="stack-col" style={{ gap: '0.5rem' }}>
                          {currentGameHighlights[currentGameHighlights.length - 1].highlights.map(
                            (hl, idx) => (
                              <div key={idx} className="crease-row">
                                <div>
                                  <strong style={{ color: 'var(--gold)' }}>{hl.title}: </strong>
                                  <span>{hl.detail}</span>
                                </div>
                                {hl.over ? (
                                  <button
                                    type="button"
                                    className="btn-ghost-sm"
                                    onClick={() => setReplayOver(hl.over)}
                                  >
                                    Ov {hl.over}
                                  </button>
                                ) : null}
                              </div>
                            ),
                          )}
                        </div>
                      </section>
                    ) : null}
                  </>
                ) : null}

                {activeTab === 'scorecard' ? (
                  <FullScorecard
                    scorecard={scorecard}
                    currentInnings={match.innings}
                  />
                ) : null}

                {activeTab === 'predict' ? (
                  <PredictionPanel
                    match={match}
                    balls={balls}
                    standings={standings}
                    user={user}
                    token={token}
                    onOpenAuth={() => setAuthOpen(true)}
                    showLeaderboardByDefault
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
                      setActiveTab('live');
                    }}
                  />
                ) : null}
              </div>
            </div>
          </>
        ) : null}
      </main>

      {/* Mobile Bottom Nav (< 900px) */}
      <nav className="pro-mobile-nav" role="tablist" aria-label="Mobile Navigation">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={activeTab === t.id}
            className="pro-mobile-btn"
            onClick={() => {
              setActiveTab(t.id);
              window.scrollTo({ top: t.id === 'live' ? 0 : 280, behavior: 'smooth' });
            }}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={onAuthenticated}
      />
    </div>
  );
}
