import type { BallEvent, MatchSnapshot } from '../types';
import type { ConnectionState, ReactionKind } from '../hooks/useMatchSocket';
import { getBallMarkerLabel } from './BallPill';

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
  if (ball.is_wicket) return 'delivery-chip is-wicket';
  if (ball.batter_runs === 4 || ball.batter_runs === 6) return 'delivery-chip is-boundary';
  if (!ball.is_legal || ball.extra_type !== 'none') return 'delivery-chip is-extra';
  return 'delivery-chip';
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

  const statusText =
    connectionState === 'live'
      ? 'LIVE DEMO'
      : connectionState === 'reconnecting'
        ? 'RECONNECTING'
        : connectionState === 'offline'
          ? 'OFFLINE'
          : 'CONNECTING';

  const battingFullName =
    match.batting_team === match.team_a_short ? match.team_a : match.team_b;
  const battingFirstWord = battingFullName.split(' ')[0].toUpperCase();

  const chaseHighlight =
    match.innings === 2 && match.target !== null
      ? `${battingFirstWord}`
      : `${battingFirstWord}`;

  const chaseSuffix =
    match.innings === 2 && match.target !== null
      ? `CHASING ${match.target}`
      : `BATTING · 1ST INN`;

  return (
    <section
      className={`stadium-hero ${reactionClass}`}
      aria-label="Live Match Scoreboard"
    >
      <img
        src="/stadium-night.jpg"
        alt=""
        className="stadium-hero-bg"
        aria-hidden="true"
      />
      <div className="stadium-floodlight-fx" aria-hidden="true" />
      <div className="stadium-hero-scrim" aria-hidden="true" />

      <div className="stadium-hero-content">
        {/* 1. LIVE DEMO badge */}
        <div className="hero-meta-row">
          <span className={`live-demo-badge state-${connectionState}`} role="status">
            <span className="live-dot" aria-hidden="true" />
            {statusText}
          </span>
          {caughtUpNotice ? (
            <span className="caught-up-pill" role="status">
              {caughtUpNotice}
            </span>
          ) : null}
          {connectionState === 'offline' && offlineSavedAt ? (
            <span className="caught-up-pill">
              Saved {new Date(offlineSavedAt).toLocaleTimeString()}
            </span>
          ) : null}
        </div>

        {/* 2. Team Matchup */}
        <div className="hero-teams-matchup">
          <div className={`hero-team ${match.batting_team === match.team_a_short ? 'is-batting' : ''}`}>
            <svg className="team-mark" viewBox="0 0 28 24" aria-hidden="true">
              <path d="M2 22V2h5l7 10L21 2h5v20h-4.5V9.5L14 20 6.5 9.5V22H2z" fill="currentColor" />
            </svg>
            <div className="team-name-stack">
              <span>{match.team_a.split(' ')[0].toUpperCase()}</span>
              <span>{match.team_a.split(' ').slice(1).join(' ').toUpperCase()}</span>
            </div>
          </div>

          <span className="hero-vs">VS</span>

          <div className={`hero-team ${match.batting_team === match.team_b_short ? 'is-batting' : ''}`}>
            <svg className="team-mark team-mark-lime" viewBox="0 0 28 24" aria-hidden="true">
              <path d="M23 3H9L3 12h11l-4 9h14l4-9H17l6-9z" fill="currentColor" />
            </svg>
            <div className="team-name-stack">
              <span>{match.team_b.split(' ')[0].toUpperCase()}</span>
              <span>{match.team_b.split(' ').slice(1).join(' ').toUpperCase()}</span>
            </div>
          </div>
        </div>

        {/* 3. Oversized Score */}
        <div className="hero-score-wrap">
          <div
            key={match.seq}
            className="hero-score-digits score-tick"
            aria-live="polite"
          >
            {match.runs}/{match.wickets}
          </div>
          {reaction === 'wicket' ? (
            <span className="hero-wicket-alert" role="alert">
              WICKET
            </span>
          ) : reaction === 'six' ? (
            <span className="hero-boundary-alert" role="status">
              SIX +6
            </span>
          ) : reaction === 'four' ? (
            <span className="hero-boundary-alert" role="status">
              FOUR +4
            </span>
          ) : null}
        </div>

        {/* 4. Innings / Chase Strip */}
        <div className="hero-chase-strip">
          <span>
            <span className="chase-highlight">{chaseHighlight}</span>{' '}
            <span className="chase-meta">{chaseSuffix}</span>
          </span>
          <span className="strip-sep" aria-hidden="true">|</span>
          <span className="chase-meta">{match.overs} OVERS</span>
          {match.innings === 2 && runsNeeded !== null ? (
            <>
              <span className="strip-sep" aria-hidden="true">|</span>
              <span className="chase-sub">
                {runsNeeded === 0
                  ? 'Target reached'
                  : `${runsNeeded} needed from ${ballsRemaining} ${ballsRemaining === 1 ? 'ball' : 'balls'}`}
              </span>
              <span className="strip-sep" aria-hidden="true">|</span>
              <span className="chase-sub">TARGET {match.target}</span>
            </>
          ) : (
            <>
              <span className="strip-sep" aria-hidden="true">|</span>
              <span className="chase-sub">RR {match.run_rate.toFixed(2)}</span>
            </>
          )}
        </div>

        {/* 5. Last 6 Delivery Chips */}
        <div className="hero-deliveries-block">
          <span className="deliveries-eyebrow">LAST 6 DELIVERIES</span>
          <div className="deliveries-row" aria-label="Last 6 deliveries">
            {lastSixBalls.length === 0 ? (
              <span className="hero-league-text">Awaiting first delivery</span>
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

        {/* 6. Latest-Ball Row */}
        <div className="hero-latest-ball">
          {latestBall ? (
            <span className="latest-desc">
              <strong>Latest ball</strong> · {latestBall.over - 1}.{latestBall.ball_in_over} ·{' '}
              {latestBall.commentary || latestBall.factual_label}
            </span>
          ) : (
            <span className="latest-desc">Latest ball · Waiting for first delivery...</span>
          )}
        </div>
      </div>
    </section>
  );
}
