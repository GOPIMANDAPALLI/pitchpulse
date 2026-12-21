import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api';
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
import { useMatchSocket } from './hooks/useMatchSocket';
import type { ScorecardData, User } from './types';

type Tab = 'live' | 'matches' | 'predict' | 'chat' | 'ask';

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
  const [authOpen, setAuthOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('live');
  const [replayOver, setReplayOver] = useState<number | null>(null);
  const [scorecard, setScorecard] = useState<ScorecardData | null>(null);
  const [wicketAlerts, setWicketAlerts] = useState(false);
  const lastNotifiedWicketSeqRef = useRef<number>(0);
  const replaySectionRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    if (!wicketAlerts || !latestBall?.is_wicket) return;
    if (latestBall.seq <= lastNotifiedWicketSeqRef.current) return;
    lastNotifiedWicketSeqRef.current = latestBall.seq;
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(
        `WICKET! ${latestBall.batting_team} ${latestBall.score.runs}/${latestBall.score.wickets}`,
        {
          body: `${latestBall.dismissed_batter} (${latestBall.wicket_type}) b ${latestBall.bowler}`,
        },
      );
    }
  }, [wicketAlerts, latestBall]);

  async function toggleWicketAlerts() {
    if (wicketAlerts) {
      setWicketAlerts(false);
      return;
    }
    if (!('Notification' in window)) return;
    if (Notification.permission === 'granted') {
      setWicketAlerts(true);
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      setWicketAlerts(true);
    }
  }

  const reversedFeed = useMemo(
    () => [...currentInningsBalls].reverse().slice(0, 24),
    [currentInningsBalls],
  );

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
  }

  function openOverReplay(overNum?: number) {
    const target =
      overNum ??
      (completedOvers.length > 0 ? completedOvers[completedOvers.length - 1] : null);
    if (target !== null) {
      setReplayOver(target);
      setActiveTab('live');
      window.setTimeout(() => {
        replaySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    }
  }

  return (
    <div className="app-root">
      <header className="top-header">
        <div className="top-header-inner">
          <a
            href="#top"
            className="brand-wordmark"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('live');
            }}
          >
            <span className="brand-slashes">//</span> PitchPulse
          </a>

          <nav className="desktop-nav" aria-label="Primary Navigation">
            {(
              [
                ['live', 'Live'],
                ['matches', 'Matches'],
                ['predict', 'Predict'],
                ['chat', 'Chat'],
                ['ask', 'Ask'],
              ] as Array<[Tab, string]>
            ).map(([tabKey, label]) => (
              <button
                key={tabKey}
                type="button"
                className={`nav-link-btn ${activeTab === tabKey ? 'is-active' : ''}`}
                onClick={() => setActiveTab(tabKey)}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="header-right">
            <span className="live-demo-outline-pill" role="status">
              <span className="live-dot-lime" aria-hidden="true" />
              LIVE DEMO
            </span>

            {'Notification' in window ? (
              <button
                type="button"
                className={`btn-ghost-sm wicket-alerts-btn ${wicketAlerts ? 'is-active-lime' : ''}`}
                onClick={() => void toggleWicketAlerts()}
              >
                {wicketAlerts ? 'Alerts On' : 'Alerts'}
              </button>
            ) : null}

            {user?.role === 'admin' && token && match ? (
              <button
                type="button"
                className="btn-ghost-sm"
                onClick={() => void api.adminSimulate(match.id, token)}
              >
                + Ball
              </button>
            ) : null}

            {user ? (
              <button type="button" className="btn-ghost-sm" onClick={handleLogout}>
                {user.name} · Sign out
              </button>
            ) : (
              <button
                type="button"
                className="btn-ghost-sm"
                onClick={() => setAuthOpen(true)}
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="main-content">
        {loading && !match ? (
          <div className="panel-card" style={{ margin: '1rem' }}>
            Loading live night-match broadcast...
          </div>
        ) : error && !match ? (
          <div className="error-banner" role="alert" style={{ margin: '1rem' }}>
            {error}
          </div>
        ) : match ? (
          <>
            <ScoreboardHero
              match={match}
              latestBall={latestBall}
              reaction={reaction}
              connectionState={connectionState}
              caughtUpNotice={caughtUpNotice}
              offlineSavedAt={offlineSavedAt}
            />

            <div className="lower-container">
              {/* Primary 50:50 Symmetrical Timeline + Prediction Row */}
              <div className="primary-split-grid-even">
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

              {activeTab === 'matches' ? (
                <section className="panel-card" aria-label="Active Matches">
                  <div className="panel-header">
                    <h2 className="panel-eyebrow">LIVE MATCHES</h2>
                    <span className="muted-text">Match ID: {match.id} · Game #{match.game_number}</span>
                  </div>
                  <div className="highlight-row">
                    <div>
                      <strong>{match.title}</strong>
                      <div className="muted-text">
                        {match.venue} · {match.batting_team} {match.runs}/{match.wickets} ({match.overs} ov) · Seq #{match.seq}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn-ghost-sm is-active-lime"
                      onClick={() => setActiveTab('live')}
                    >
                      Watch Live
                    </button>
                  </div>
                </section>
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

              {/* Scorecard, Chase/Crease, Feed, Chat & Ask */}
              <div className="feed-and-tools-grid">
                <div className="side-panels-stack">
                  <ChaseAndCreasePanel
                    match={match}
                    latestBall={latestBall}
                    scorecard={scorecard}
                  />

                  <section className="panel-card" aria-label="Ball-by-ball commentary feed">
                    <div className="panel-header">
                      <h2 className="panel-eyebrow">BALL-BY-BALL FEED</h2>
                      <span className="muted-text">
                        Innings {match.innings} · {match.batting_team} · Seq #{match.seq}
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
                            <div className="ball-feed-left">
                              <BallPill ball={b} />
                              <span className="ball-over-tag">
                                {b.over - 1}.{b.ball_in_over}
                              </span>
                            </div>
                            <div>
                              <div className="ball-feed-actors">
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
                </div>

                <div className="side-panels-stack">
                  <FullScorecard
                    scorecard={scorecard}
                    currentInnings={match.innings}
                  />

                  {activeTab !== 'chat' ? (
                    <ChatPanel
                      matchId={match.id}
                      messages={chatMessages}
                      user={user}
                      token={token}
                      onOpenAuth={() => setAuthOpen(true)}
                    />
                  ) : null}

                  {activeTab !== 'ask' ? (
                    <AskPanel
                      matchId={match.id}
                      onJumpToOver={(over) => openOverReplay(over)}
                    />
                  ) : null}
                </div>
              </div>

              <div ref={replaySectionRef} className="secondary-grid">
                <OverReplayPanel
                  balls={balls}
                  currentGameId={match.game_id}
                  currentInnings={match.innings}
                  selectedOver={replayOver}
                  onSelectOver={setReplayOver}
                />

                {currentGameHighlights.length > 0 ? (
                  <section className="panel-card" aria-label="AI Innings Highlights">
                    <div className="panel-header">
                      <h2 className="panel-eyebrow">INNINGS HIGHLIGHTS</h2>
                      <span className="muted-text">
                        Innings {currentGameHighlights[currentGameHighlights.length - 1].innings}
                      </span>
                    </div>
                    <div style={{ display: 'grid', gap: '0.5rem' }}>
                      {currentGameHighlights[currentGameHighlights.length - 1].highlights.map(
                        (hl, idx) => (
                          <div key={idx} className="highlight-row">
                            <div>
                              <strong style={{ color: 'var(--lime)', fontSize: '0.82rem' }}>
                                {hl.title}:{' '}
                              </strong>
                              <span style={{ fontSize: '0.86rem' }}>{hl.detail}</span>
                            </div>
                            {hl.over ? (
                              <button
                                type="button"
                                className="btn-ghost-sm"
                                onClick={() => openOverReplay(hl.over!)}
                              >
                                Over {hl.over}
                              </button>
                            ) : null}
                          </div>
                        ),
                      )}
                    </div>
                  </section>
                ) : null}
              </div>
            </div>
          </>
        ) : null}
      </main>

      <nav className="mobile-bottom-bar" aria-label="Mobile Navigation">
        {(['live', 'predict', 'chat', 'ask'] as Tab[]).map((tab) => (
          <button
            key={tab}
            type="button"
            className={`mobile-nav-btn ${activeTab === tab ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab(tab);
              window.scrollTo({ top: tab === 'live' ? 0 : 420, behavior: 'smooth' });
            }}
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

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
