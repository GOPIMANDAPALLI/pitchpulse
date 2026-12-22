import { useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { AccountPage } from './components/AccountPage';
import { AdminDashboardPage } from './components/AdminDashboardPage';
import { AdminLoginPage } from './components/AdminLoginPage';
import { AskPanel } from './components/AskPanel';
import { AuthModal } from './components/AuthModal';
import { BallPill } from './components/BallPill';
import { ChaseAndCreasePanel } from './components/ChaseAndCreasePanel';
import { ChatPanel } from './components/ChatPanel';
import { FullScorecard } from './components/FullScorecard';
import { HomeDashboardPage } from './components/HomeDashboardPage';
import { OverReplayPanel } from './components/OverReplayPanel';
import { PredictionPanel } from './components/PredictionPanel';
import { ScoreboardHero } from './components/ScoreboardHero';
import { WelcomePage } from './components/WelcomePage';
import { useMatchSocket } from './hooks/useMatchSocket';
import type { ScorecardData, User } from './types';

type Tab = 'live' | 'scorecard' | 'predict' | 'chat' | 'ask';
type ViewMode = 'desktop' | 'mobile';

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

  async function handleLogout() {
    if (token) {
      await api.logout(token).catch(() => {});
    }
    setToken(null);
    setUser(null);
    localStorage.removeItem(AUTH_STORAGE_KEY);
    navigate('/');
  }

  if (pathname === '/') {
    return <WelcomePage onAuthenticated={handleAuthenticated} onNavigate={navigate} />;
  }

  if (pathname === '/home') {
    return (
      <HomeDashboardPage
        user={user}
        onNavigate={navigate}
        onLogout={() => void handleLogout()}
      />
    );
  }

  if (pathname === '/account' || pathname === '/profile') {
    return (
      <AccountPage
        user={user}
        token={token}
        onNavigate={navigate}
        onLogout={() => void handleLogout()}
      />
    );
  }

  if (pathname === '/admin/login') {
    if (user?.role === 'admin' && token) {
      return (
        <AdminDashboardPage
          user={user}
          token={token}
          onNavigate={navigate}
          onLogout={() => void handleLogout()}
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
        onLogout={() => void handleLogout()}
      />
    );
  }

  return (
    <MatchCentreView
      token={token}
      user={user}
      onAuthenticated={handleAuthenticated}
      onLogout={() => void handleLogout()}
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
  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'mobile' : 'desktop',
  );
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
    ballAlert,
    animateSeq,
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

  const lastFiveBalls = useMemo(
    () => currentInningsBalls.slice(-5),
    [currentInningsBalls],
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
    () => [...currentInningsBalls].reverse().slice(0, 30),
    [currentInningsBalls],
  );

  function openOverReplay(overNum?: number) {
    const target =
      overNum ??
      (completedOvers.length > 0 ? completedOvers[completedOvers.length - 1] : null);
    if (target !== null) {
      setReplayOver(target);
      setActiveTab('live');
    }
  }

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'live', label: 'LIVE' },
    { id: 'scorecard', label: 'SCORECARD' },
    { id: 'predict', label: 'PREDICT' },
    { id: 'chat', label: 'FAN CHAT' },
    { id: 'ask', label: 'ASK AI' },
  ];

  return (
    <div className={`pp-fixed-shell ${viewMode === 'mobile' ? 'is-mobile-view' : ''}`}>
      {/* Full-Screen Stadium Background */}
      <div className="pp-full-stadium-bg" aria-hidden="true" />
      <div className="pp-full-stadium-scrim" aria-hidden="true" />

      {/* Top Header + 6-Tab Pill Bar */}
      <header className="pp-stage-header">
        <div className="pp-stage-header-top">
          <div className="pp-brand-group">
            <a
              href="/match/demo"
              className="pp-brand-logo-link"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('live');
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
              <span className="pp-word-white">Pitch</span>
              <span className="pp-word-lime">Pulse</span>
            </a>
            <span className="pp-brand-tagline">Feel every ball.</span>
          </div>

          <div className="pp-device-switch-center">
            <div className="pp-device-switch" role="group" aria-label="Viewport Mode">
              <button
                type="button"
                className={`pp-device-btn ${viewMode === 'desktop' ? 'is-active' : ''}`}
                onClick={() => setViewMode('desktop')}
                aria-label="Desktop view"
                title="Desktop view"
              >
                <svg width="16" height="14" viewBox="0 0 20 16" aria-hidden="true">
                  <rect x="1" y="1" width="18" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
                  <line x1="6" y1="15" x2="14" y2="15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
              <button
                type="button"
                className={`pp-device-btn ${viewMode === 'mobile' ? 'is-active' : ''}`}
                onClick={() => setViewMode('mobile')}
                aria-label="Mobile view"
                title="Mobile view"
              >
                <svg width="12" height="16" viewBox="0 0 14 20" aria-hidden="true">
                  <rect x="1.5" y="1" width="11" height="18" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
                  <circle cx="7" cy="16" r="1" fill="currentColor" />
                </svg>
              </button>
            </div>
          </div>

          <div className="pp-stage-header-controls">

            {caughtUpNotice ? (
              <span className="pp-caughtup-pill" role="status">{caughtUpNotice}</span>
            ) : null}
            {connectionState === 'offline' && offlineSavedAt ? (
              <span className="pp-caughtup-pill">Offline</span>
            ) : null}

            {user ? (
              <>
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
                  onClick={() => onNavigate('/account')}
                >
                  My Account
                </button>
              </>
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

        <nav className="pp-six-tabs" role="tablist" aria-label="Match Centre Sections">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              className={`pp-six-tab ${activeTab === t.id ? 'is-active' : ''}`}
              onClick={() => setActiveTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Fixed Main Stage + Internally Scrollable Details Card */}
      <main className="pp-stage-main">
        {loading && !match ? (
          <div className="pp-floating-card">Loading live night-match broadcast...</div>
        ) : error && !match ? (
          <div className="pp-floating-card">
            <div className="pp-error-box" role="alert">{error}</div>
          </div>
        ) : match ? (
          <>
            <ScoreboardHero
              match={match}
              latestBall={latestBall}
              lastFiveBalls={lastFiveBalls}
              reaction={reaction}
              ballAlert={ballAlert}
              hasCompletedOvers={completedOvers.length > 0}
              onOpenReplay={() => openOverReplay()}
              animateSeq={animateSeq}
            />

            <section
              className={`pp-floating-details-card ${activeTab === 'live' ? 'is-live-split' : ''}`}
              aria-label="Match Details Panel"
            >
              <div className="pp-details-scroll-inner">
                {activeTab === 'live' ? (
                  <div className="pp-live-split-60-40">
                    {/* LEFT PANEL — Ball-by-Ball Commentary */}
                    <section className="card pp-live-subpanel" aria-label="Ball-by-ball commentary feed">
                      <div className="card-title-row">
                        <h2 className="card-title">Ball-by-Ball Commentary</h2>
                        {completedOvers.length > 0 ? (
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                            {completedOvers.map((ov) => (
                              <button
                                key={ov}
                                type="button"
                                className={`pp-btn-outline-sm ${replayOver === ov ? 'is-active-lime' : ''}`}
                                onClick={() => setReplayOver(replayOver === ov ? null : ov)}
                              >
                                Replay Ov {ov}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <span className="muted-text">
                            Innings {match.innings} · {match.batting_team}
                          </span>
                        )}
                      </div>

                      {replayOver !== null ? (
                        <div style={{ marginBottom: '0.75rem' }}>
                          <OverReplayPanel
                            balls={balls}
                            currentGameId={match.game_id}
                            currentInnings={match.innings}
                            selectedOver={replayOver}
                            onSelectOver={setReplayOver}
                          />
                        </div>
                      ) : null}

                      <div className="ball-feed-list">
                        {reversedFeed.length === 0 ? (
                          <p className="muted-text" style={{ margin: 0 }}>First delivery coming up...</p>
                        ) : (
                          reversedFeed.map((b) => (
                            <div key={b.seq} className="ball-feed-item">
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }}>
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
                                <p className="latest-commentary">
                                  {b.commentary || 'Generating broadcast commentary...'}
                                </p>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </section>

                    {/* RIGHT PANEL — At the Crease & Chase */}
                    <ChaseAndCreasePanel
                      match={match}
                      latestBall={latestBall}
                      scorecard={scorecard}
                    />
                  </div>
                ) : null}

                {activeTab === 'scorecard' ? (
                  <div className="stack-col">
                    <FullScorecard scorecard={scorecard} match={match} />
                    {currentGameHighlights.length > 0 ? (
                      <section className="card" aria-label="Innings Highlights">
                        <div className="card-title-row">
                          <h2 className="card-title">Innings Highlights</h2>
                          <span className="muted-text">
                            Innings {currentGameHighlights[currentGameHighlights.length - 1].innings}
                          </span>
                        </div>
                        <div className="stack-col" style={{ gap: '0.45rem' }}>
                          {currentGameHighlights[currentGameHighlights.length - 1].highlights.map(
                            (hl, idx) => (
                              <div key={idx} className="crease-row">
                                <div>
                                  <strong style={{ color: '#D2FF24' }}>{hl.title}: </strong>
                                  <span>{hl.detail}</span>
                                </div>
                                {hl.over ? (
                                  <button
                                    type="button"
                                    className="pp-btn-outline-sm"
                                    onClick={() => openOverReplay(hl.over!)}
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
                    onJumpToOver={(over) => openOverReplay(over)}
                  />
                ) : null}
              </div>
            </section>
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
