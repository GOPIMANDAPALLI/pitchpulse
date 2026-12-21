import type { BallEvent, MatchSnapshot } from '../types';
import type { ConnectionState, ReactionKind } from '../hooks/useMatchSocket';
import { BallPill } from './BallPill';

interface ScoreboardHeroProps {
  match: MatchSnapshot;
  latestBall: BallEvent | null;
  currentOverBalls: BallEvent[];
  reaction: ReactionKind;
  connectionState: ConnectionState;
  caughtUpNotice: string | null;
  offlineSavedAt: string | null;
}

export function ScoreboardHero({
  match,
  latestBall,
  currentOverBalls,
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

  const currentOverNum = Math.floor(match.legal_balls / 6) + 1;
  const maxBalls = match.overs_per_innings * 6;
  const ballsRemaining = Math.max(0, maxBalls - match.legal_balls);
  const runsNeeded =
    match.innings === 2 && match.target !== null
      ? Math.max(0, match.target - match.runs)
      : null;

  return (
    <section
      className={`pro-hero ${reactionClass}`}
      aria-label="Live Match Scoreboard"
    >
      <div className="pro-hero-bg" aria-hidden="true" />
      <div className="pro-hero-scrim" aria-hidden="true" />

      <div className="pro-hero-inner">
        <div className="pro-hero-top">
          <div className="pro-match-tags">
            <span className="pro-tag-live">DEMO MATCH</span>
            <span className="pro-tag-muted">
              {match.innings === 1 ? '1st Innings' : '2nd Innings'} · {match.venue}
            </span>
            {match.result_text ? (
              <span className="pro-tag-muted">Prev: {match.result_text}</span>
            ) : null}
          </div>

          <div className="pro-hero-alerts">
            {caughtUpNotice ? (
              <span className="pro-notice-pill" role="status">
                {caughtUpNotice}
              </span>
            ) : null}
            {connectionState === 'offline' && offlineSavedAt ? (
              <span className="pro-notice-pill">
                Offline · {new Date(offlineSavedAt).toLocaleTimeString()}
              </span>
            ) : null}
          </div>
        </div>

        <div className="pro-score-grid">
          <div className="pro-score-left">
            <div className="pro-teams-line">
              <span className={`pro-team-badge ${match.batting_team === match.team_a_short ? 'is-batting' : ''}`}>
                <span className="pro-crest">M</span>
                {match.team_a}
              </span>
              <span className="pro-vs">vs</span>
              <span className={`pro-team-badge ${match.batting_team === match.team_b_short ? 'is-batting' : ''}`}>
                <span className="pro-crest pro-crest-gold">S</span>
                {match.team_b}
              </span>
            </div>

            <div className="pro-score-figure-row">
              <span className="pro-batting-code">{match.batting_team}</span>
              <span className="pro-score-big" aria-live="polite">
                {match.runs}/{match.wickets}
              </span>
              <div className="pro-score-submetrics">
                <span>
                  <strong>{match.overs}</strong> / {match.overs_per_innings} ov
                </span>
                <span>
                  RR <strong>{match.run_rate.toFixed(2)}</strong>
                </span>
              </div>
              {reaction === 'six' ? (
                <span className="pro-event-badge is-six" role="status">
                  SIX +6
                </span>
              ) : reaction === 'four' ? (
                <span className="pro-event-badge is-four" role="status">
                  FOUR +4
                </span>
              ) : reaction === 'wicket' ? (
                <span className="pro-event-badge is-wicket" role="alert">
                  WICKET
                </span>
              ) : null}
            </div>

            {match.innings === 2 && match.target !== null ? (
              <div className="pro-chase-bar">
                {runsNeeded === 0 ? (
                  <span>Chase complete · Target {match.target}</span>
                ) : (
                  <span>
                    Need <strong>{runsNeeded}</strong> runs from{' '}
                    <strong>{ballsRemaining}</strong> balls · Target {match.target}
                  </span>
                )}
              </div>
            ) : null}
          </div>

          <div className="pro-over-box" aria-label={`Current over ${currentOverNum}`}>
            <span className="pro-over-heading">THIS OVER · OVER {currentOverNum}</span>
            <div className="pro-over-pills">
              {currentOverBalls.length === 0 ? (
                <span className="muted-text">New over starting...</span>
              ) : (
                currentOverBalls.map((b) => <BallPill key={b.seq} ball={b} />)
              )}
            </div>
            {latestBall ? (
              <div className="pro-hero-latest">
                <strong>
                  {latestBall.bowler} to {latestBall.batter}
                </strong>
                <span> · {latestBall.factual_label}</span>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
