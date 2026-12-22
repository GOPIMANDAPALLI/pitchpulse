import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api';
import { AdminDashboardPage } from './components/AdminDashboardPage';
import { AdminLoginPage } from './components/AdminLoginPage';
import { AskPanel } from './components/AskPanel';
import { AuthModal } from './components/AuthModal';
import { BallPill } from './components/BallPill';
import { ChaseAndCreasePanel } from './components/ChaseAndCreasePanel';
import { ChatPanel } from './components/ChatPanel';
import { FullScorecard } from './components/FullScorecard';
import { MatchTimeline } from './components/MatchTimeline';
import { OverReplayPanel } from './components/OverReplayPanel';
import { PredictionPanel } from './components/PredictionPanel';
import { ScoreboardHero } from './components/ScoreboardHero';
import { WelcomePage } from './components/WelcomePage';
import { useMatchSocket } from './hooks/useMatchSocket';
import type { ScorecardData, User } from './types';

type Tab = 'live' | 'stats' | 'predict' | 'chat' | 'ask' | 'highlights';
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

  async function handleLogout() {
    if (token) {
      await api.logout(token).catch(() => {});
    }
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
  const replaySectionRef = useRef<HTMLDivElement | null>(null);

  const {
    match,
    balls,
    standings,
    chatMessages,
    highlights,
    connectionState,
    reaction,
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

  const lastSixBalls = useMemo(
    () => currentInningsBalls.slice(-6),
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
    () => [...currentInningsBalls].reverse().slice(0, 24),
    [currentInningsBalls],
  );

  function openOverReplay(overNum?: number) {
    const target =
      overNum ??
      (completedOvers.length > 0 ? completedOvers[completedOvers.length - 1] : null);
    if (target !== null) {
      setReplayOver(target);
      window.setTimeout(() => {
        replaySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    }
  }

  return (
    <div className={`pp-app-shell pp-fixed-viewport ${viewMode === 'mobile' ? 'is-mobile-view' : ''}`}>
      <header className="pp-header">
        <div className="pp-header-inner">
          <div className="pp-brand-group">
            <a
              href="/match/demo"
              className="pp-wordmark-sm"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('live');
              }}
            >
              <span className="pp-word-white">PITCH</span>
              <span className="pp-word-lime">PULSE</span>
            </a>
            <span className="pp-brand-tagline">Feel every ball.</span>
          </div>

          <nav className="pp-desktop-nav" aria-label="Match Centre Navigation">
            {(
              [
                ['live', 'Match Centre'],
                ['stats', 'Stats'],
                ['predict', 'Predict'],
                ['chat', 'Fan Chat'],
                ['ask', 'Ask AI'],
                ['highlights', 'Highlights'],
              ] as Array<[Tab, string]>
            ).map(([tabKey, label]) => (
              <button
                key={tabKey}
                type="button"
                className={`pp-nav-link ${activeTab === tabKey ? 'is-active' : ''}`}
                onClick={() => setActiveTab(tabKey)}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="pp-header-right">
            <div className="pp-view-switch" role="group" aria-label="Viewport Mode">
              <button
                type="button"
                className={`pp-view-btn ${viewMode === 'desktop' ? 'is-active' : ''}`}
                onClick={() => setViewMode('desktop')}
              >
                Desktop
              </button>
              <button
                type="button"
                className={`pp-view-btn ${viewMode === 'mobile' ? 'is-active' : ''}`}
                onClick={() => setViewMode('mobile')}
              >
                Mobile
              </button>
            </div>

            <span className={`pp-live-header-pill state-${connectionState}`} role="status">
              <span className="pp-live-dot-white" aria-hidden="true" />
              {connectionState === 'live' ? 'LIVE' : connectionState.toUpperCase()}
            </span>

            {user?.role === 'admin' ? (
              <button
                type="button"
                className="pp-btn-outline-sm"
                onClick={() => onNavigate('/admin')}
              >
                Admin Panel
              </button>
            ) : null}

            {user ? (
              <button type="button" className="pp-btn-outline-sm" onClick={onLogout}>
                {user.name} · Sign out
              </button>
            ) : (
              <button
                type="button"
                className="pp-btn-outline-sm"
                onClick={() => onNavigate('/')}
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="pp-fixed-main">
        {loading && !match ? (
          <div className="pp-lower-wrap">
            <div className="card">Loading live night-match broadcast...</div>
          </div>
        ) : error && !match ? (
          <div className="pp-lower-wrap">
            <div className="pp-error-box" role="alert">{error}</div>
          </div>
        ) : match ? (
          <>
            <ScoreboardHero
              match={match}
              latestBall={latestBall}
              lastSixBalls={lastSixBalls}
              reaction={reaction}
              connectionState={connectionState}
              caughtUpNotice={caughtUpNotice}
              offlineSavedAt={offlineSavedAt}
              animateSeq={animateSeq}
            />

            <div className="pp-details-scroll-area">
              <div className="pp-lower-wrap">
              {/* Primary 65:35 Desktop / 60:40 Tablet / Stacked Mobile Row */}
              <div className="pp-primary-split">
                <MatchTimeline
                  match={match}
                  balls={balls}
                  hasCompletedOvers={completedOvers.length > 0}
                  onOpenReplay={(ov) => openOverReplay(ov)}
                />

                <PredictionPanel
                  match={match}
                  balls={balls}
                  standings={standings}
                  user={user}
                  token={token}
                  onOpenAuth={() => setAuthOpen(true)}
                  showLeaderboardByDefault={activeTab === 'predict'}
                />
              </div>

              {/* Active Tab Panels */}
              {activeTab === 'stats' ? (
                <div className="pp-two-col">
                  <FullScorecard scorecard={scorecard} currentInnings={match.innings} />
                  <ChaseAndCreasePanel match={match} latestBall={latestBall} scorecard={scorecard} />
                </div>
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

              {activeTab === 'highlights' ? (
                <div className="pp-two-col">
                  <section className="card" aria-label="Innings Highlights">
                    <div className="card-title-row">
                      <h2 className="card-title">Innings Highlights</h2>
                      <span className="muted-text">
                        {currentGameHighlights.length > 0
                          ? `Innings ${currentGameHighlights[currentGameHighlights.length - 1].innings}`
                          : 'Generated at innings end'}
                      </span>
                    </div>
                    {currentGameHighlights.length === 0 ? (
                      <p className="muted-text" style={{ margin: 0 }}>
                        Highlights will appear when the current innings completes.
                      </p>
                    ) : (
                      <div className="stack-col" style={{ gap: '0.5rem' }}>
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
                    )}
                  </section>
                  <OverReplayPanel
                    balls={balls}
                    currentGameId={match.game_id}
                    currentInnings={match.innings}
                    selectedOver={replayOver}
                    onSelectOver={setReplayOver}
                  />
                </div>
              ) : null}

              {/* Lower Feed, Crease/Scorecard, Chat & Ask */}
              {activeTab === 'live' ? (
                <div className="pp-two-col">
                  <div className="stack-col">
                    <section className="card" aria-label="Ball-by-ball commentary feed">
                      <div className="card-title-row">
                        <h2 className="card-title">Ball-by-Ball Commentary</h2>
                        <span className="muted-text">
                          Innings {match.innings} · {match.batting_team}
                        </span>
                      </div>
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

                    <div ref={replaySectionRef}>
                      <OverReplayPanel
                        balls={balls}
                        currentGameId={match.game_id}
                        currentInnings={match.innings}
                        selectedOver={replayOver}
                        onSelectOver={setReplayOver}
                      />
                    </div>
                  </div>

                  <div className="stack-col">
                    <ChaseAndCreasePanel match={match} latestBall={latestBall} scorecard={scorecard} />
                    <FullScorecard scorecard={scorecard} currentInnings={match.innings} />
                  </div>
                </div>
              ) : null}
              </div>
            </div>
          </>
        ) : null}
      </main>

      {/* Mobile Bottom Nav (< 768px): Live, Predict, Chat, Ask */}
      <nav className="pp-mobile-bottom" aria-label="Mobile Navigation">
        {(
          [
            ['live', 'Live'],
            ['predict', 'Predict'],
            ['chat', 'Chat'],
            ['ask', 'Ask'],
          ] as Array<[Tab, string]>
        ).map(([tabKey, label]) => (
          <button
            key={tabKey}
            type="button"
            className={`pp-mobile-tab ${activeTab === tabKey ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab(tabKey);
              window.scrollTo({ top: tabKey === 'live' ? 0 : 420, behavior: 'smooth' });
            }}
          >
            {label}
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
