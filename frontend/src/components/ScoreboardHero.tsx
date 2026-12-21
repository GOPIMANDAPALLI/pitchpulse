import type { BallEvent, MatchSnapshot } from '../types';
import type { ConnectionState, ReactionKind } from '../hooks/useMatchSocket';
import { getBallMarkerLabel } from './BallPill';

interface ScoreboardHeroProps {
  match: MatchSnapshot;
  latestBall: BallEvent | null;
  reaction: ReactionKind;
  connectionState: ConnectionState;
  caughtUpNotice: string | null;
  offlineSavedAt: string | null;
}

export function ScoreboardHero({
  match,
  latestBall,
  reaction,
  connectionState,
  caughtUpNotice,
  offlineSavedAt,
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

  const battingFullName =
    match.batting_team === match.team_a_short ? match.team_a : match.team_b;

  const statusLine =
    match.innings === 2 && match.target !== null
      ? runsNeeded === 0
        ? `${battingFullName} won the chase`
        : `${battingFullName} chasing ${match.target} · Need ${runsNeeded} off ${ballsRemaining}b (RR ${match.run_rate.toFixed(2)})`
      : `${battingFullName} are batting · RR ${match.run_rate.toFixed(2)}`;

  const liveBadgeLabel =
    connectionState === 'live'
      ? 'LIVE'
      : connectionState === 'reconnecting'
        ? 'RECONNECTING'
        : connectionState === 'offline'
          ? 'OFFLINE'
          : 'CONNECTING';

  return (
    <section
      className={`stadium-hero-centered ${reactionClass}`}
      aria-label="Live Match Scoreboard"
    >
      <img
        src="/stadium-night.jpg"
        alt=""
        className="stadium-hero-bg"
        aria-hidden="true"
      />
      <div className="stadium-floodlight-fx" aria-hidden="true" />
      <div className="stadium-hero-scrim-centered" aria-hidden="true" />

      <div className="stadium-hero-inner-centered">
        {/* Centered Team Logos */}
        <div className="centered-matchup">
          <div className={`centered-team ${match.batting_team === match.team_a_short ? 'is-batting' : ''}`}>
            <svg className="centered-logo" viewBox="0 0 48 40" aria-hidden="true">
              <path d="M4 36V4h8l12 17L36 4h8v32h-8V16L24 33 12 16v20H4z" fill="currentColor" />
            </svg>
            <div className="centered-team-name">
              <span>{match.team_a.split(' ')[0].toUpperCase()}</span>
              <span>{match.team_a.split(' ').slice(1).join(' ').toUpperCase()}</span>
            </div>
          </div>

          <span className="centered-vs">VS</span>

          <div className={`centered-team ${match.batting_team === match.team_b_short ? 'is-batting' : ''}`}>
            <svg className="centered-logo centered-logo-lime" viewBox="0 0 48 40" aria-hidden="true">
              <path d="M39 5H15L5 20h19l-7 15h24l7-15H29l10-15z" fill="currentColor" />
            </svg>
            <div className="centered-team-name">
              <span>{match.team_b.split(' ')[0].toUpperCase()}</span>
              <span>{match.team_b.split(' ').slice(1).join(' ').toUpperCase()}</span>
            </div>
          </div>
        </div>

        {/* Centered LIVE | T20 Pill */}
        <div className="centered-pill-row">
          <div className="live-t20-pill">
            <span className={`live-pill-left state-${connectionState}`}>
              <span className="live-dot-dark" aria-hidden="true" />
              {liveBadgeLabel}
            </span>
            <span className="live-pill-right">T20 · INN {match.innings}</span>
          </div>
          {caughtUpNotice ? (
            <span className="caught-up-pill" role="status">
              {caughtUpNotice}
            </span>
          ) : null}
          {connectionState === 'offline' && offlineSavedAt ? (
            <span className="caught-up-pill">
              Offline · {new Date(offlineSavedAt).toLocaleTimeString()}
            </span>
          ) : null}
        </div>

        {/* Centered Big Score | Overs */}
        <div className="centered-score-row">
          <span className="centered-score-digits" aria-live="polite">
            {match.runs}/{match.wickets}
          </span>
          <span className="centered-score-sep" aria-hidden="true" />
          <span className="centered-overs-text">{match.overs} OVERS</span>
        </div>

        {reaction === 'wicket' ? (
          <div className="hero-wicket-alert" role="alert">
            WICKET! {latestBall?.dismissed_batter} ({latestBall?.wicket_type})
          </div>
        ) : reaction === 'six' ? (
          <div className="hero-boundary-alert" role="status">
            SIX! +6
          </div>
        ) : reaction === 'four' ? (
          <div className="hero-boundary-alert" role="status">
            FOUR! +4
          </div>
        ) : null}

        <p className="centered-status-line">{statusLine}</p>

        {/* Full-Width Latest Ball Bar */}
        <div className="latest-ball-bar" aria-label="Latest Delivery">
          <span className="latest-ball-label">LATEST BALL</span>
          {latestBall ? (
            <div className="latest-ball-content">
              <span className="latest-ball-over">
                {latestBall.over - 1}.{latestBall.ball_in_over}
              </span>
              <span
                className={`latest-ball-dot ${
                  latestBall.is_wicket
                    ? 'is-wicket'
                    : latestBall.batter_runs === 4 || latestBall.batter_runs === 6
                      ? 'is-boundary'
                      : ''
                }`}
              >
                {getBallMarkerLabel(latestBall)}
              </span>
              <span className="latest-ball-text">
                {latestBall.commentary ||
                  `${latestBall.bowler} to ${latestBall.batter} — ${latestBall.factual_label}`}
              </span>
            </div>
          ) : (
            <span className="latest-ball-text">Waiting for first delivery...</span>
          )}
        </div>
      </div>
    </section>
  );
}
