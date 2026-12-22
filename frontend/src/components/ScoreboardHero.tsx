import type { BallEvent, MatchSnapshot } from '../types';
import type { ConnectionState, ReactionKind } from '../hooks/useMatchSocket';
import { getBallMarkerLabel } from './BallPill';
import { LivePitchVisual } from './LivePitchVisual';

interface ScoreboardHeroProps {
  match: MatchSnapshot;
  latestBall: BallEvent | null;
  lastSixBalls: BallEvent[];
  reaction: ReactionKind;
  connectionState: ConnectionState;
  caughtUpNotice: string | null;
  offlineSavedAt: string | null;
  animateSeq: number | null;
}

function getChipClass(ball: BallEvent): string {
  if (ball.is_wicket) return 'pp-chip is-wicket';
  if (ball.batter_runs === 4 || ball.batter_runs === 6) return 'pp-chip is-boundary';
  if (!ball.is_legal || ball.extra_type !== 'none') return 'pp-chip is-extra';
  return 'pp-chip';
}

export function ScoreboardHero({
  match,
  latestBall,
  lastSixBalls,
  reaction,
  connectionState,
  caughtUpNotice,
  offlineSavedAt,
  animateSeq,
}: ScoreboardHeroProps) {
  const reactionClass =
    reaction === 'four'
      ? 'reaction-four'
      : reaction === 'six'
        ? 'reaction-six'
        : reaction === 'wicket'
          ? 'reaction-wicket'
          : '';

  const maxBalls = match.overs_per_innings * 6;
  const ballsRemaining = Math.max(0, maxBalls - match.legal_balls);
  const runsNeeded =
    match.innings === 2 && match.target !== null
      ? Math.max(0, match.target - match.runs)
      : null;

  const badgeText =
    connectionState === 'live'
      ? 'LIVE DEMO'
      : connectionState === 'reconnecting'
        ? 'RECONNECTING'
        : connectionState === 'offline'
          ? 'OFFLINE'
          : 'CONNECTING';

  return (
    <section
      className={`pp-hero ${reactionClass}`}
      aria-label="Live Match Scoreboard"
    >
      <div className="pp-hero-bg" aria-hidden="true" />
      <div className="pp-hero-scrim" aria-hidden="true" />

      <div className="pp-hero-inner">
        <div className="pp-hero-center-col">
          {/* Centered Team Logos (same M & S SVG marks on desktop and mobile) */}
          <div className="pp-matchup-row">
          <div className={`pp-team-col ${match.batting_team === match.team_a_short ? 'is-batting' : ''}`}>
            <svg className="pp-team-svg" viewBox="0 0 48 40" aria-hidden="true">
              <path d="M4 36V4h8l12 17L36 4h8v32h-8V16L24 33 12 16v20H4z" fill="currentColor" />
            </svg>
            <div className="pp-team-label">
              <span>{match.team_a.split(' ')[0].toUpperCase()}</span>
              <span>{match.team_a.split(' ').slice(1).join(' ').toUpperCase()}</span>
            </div>
          </div>

          <div className="pp-vs-col" aria-hidden="true">
            <span className="pp-vs-text">VS</span>
            <span className="pp-vs-slash" />
          </div>

          <div className={`pp-team-col ${match.batting_team === match.team_b_short ? 'is-batting' : ''}`}>
            <svg className="pp-team-svg pp-team-svg-lime" viewBox="0 0 48 40" aria-hidden="true">
              <path d="M39 5H15L5 20h19l-7 15h24l7-15H29l10-15z" fill="currentColor" />
            </svg>
            <div className="pp-team-label">
              <span>{match.team_b.split(' ')[0].toUpperCase()}</span>
              <span>{match.team_b.split(' ').slice(1).join(' ').toUpperCase()}</span>
            </div>
          </div>
        </div>

        {/* LIVE DEMO Red Pill */}
        <div className="pp-hero-pill-row">
          <span className={`pp-live-demo-pill state-${connectionState}`} role="status">
            {badgeText}
          </span>
          {caughtUpNotice ? (
            <span className="pp-caughtup-pill" role="status">
              {caughtUpNotice}
            </span>
          ) : null}
          {connectionState === 'offline' && offlineSavedAt ? (
            <span className="pp-caughtup-pill">
              Offline · {new Date(offlineSavedAt).toLocaleTimeString()}
            </span>
          ) : null}
        </div>

        {/* Oversized Score with Lime Slashes */}
        <div className="pp-score-stage">
          <span className="pp-score-slash" aria-hidden="true">/</span>
          <span key={match.seq} className="pp-score-digits" aria-live="polite">
            {match.runs}/{match.wickets}
          </span>
          <span className="pp-score-slash" aria-hidden="true">/</span>
        </div>

        {reaction === 'wicket' ? (
          <div className="pp-wicket-banner" role="alert">
            WICKET · {latestBall?.dismissed_batter} ({latestBall?.wicket_type})
          </div>
        ) : null}

        {/* Overs & Chase Strip */}
        <div className="pp-chase-pill">
          <span>OVERS {match.overs}</span>
          <span className="pp-chase-sep" aria-hidden="true">|</span>
          {match.innings === 2 && match.target !== null ? (
            <span className="pp-chase-lime">
              {runsNeeded === 0
                ? `TARGET ${match.target} REACHED`
                : `CHASE: ${runsNeeded} NEEDED FROM ${ballsRemaining} BALLS`}
            </span>
          ) : (
            <span className="pp-chase-lime">
              1ST INNINGS · {match.batting_team} · RR {match.run_rate.toFixed(2)}
            </span>
          )}
        </div>

        {/* Recent Balls (Last 6 Deliveries) */}
        <div className="pp-recent-balls-bar" aria-label="Last 6 deliveries">
          <span className="pp-recent-label">RECENT BALLS</span>
          <div className="pp-recent-chips">
            {lastSixBalls.length === 0 ? (
              <span className="muted-text">Awaiting first ball</span>
            ) : (
              lastSixBalls.map((b) => (
                <span
                  key={b.seq}
                  className={`${getChipClass(b)} ${b.seq === animateSeq ? 'chip-enter' : ''}`}
                  title={b.factual_label}
                >
                  {getBallMarkerLabel(b)}
                </span>
              ))
            )}
          </div>
        </div>

        {/* Latest Ball Row */}
        <div className="pp-latest-ball-row" aria-label="Latest Delivery">
          <span className="pp-latest-key">LATEST BALL</span>
          {latestBall ? (
            <span className="pp-latest-val">
              {latestBall.over - 1}.{latestBall.ball_in_over} · {latestBall.bowler} to{' '}
              {latestBall.batter} — {latestBall.commentary || latestBall.factual_label}
            </span>
          ) : (
            <span className="pp-latest-val">Waiting for live delivery...</span>
          )}
        </div>
        </div>

        {/* Transparent Pitch Map: right on desktop, beneath score on mobile */}
        <div className="pp-hero-pitch-col">
          <LivePitchVisual latestBall={latestBall} />
        </div>
      </div>
    </section>
  );
}
