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

  return (
    <section
      className={`scoreboard-hero ${reactionClass}`}
      aria-label="Live Match Scoreboard"
    >
      <div className="hero-top-row">
        <div className="match-meta">
          <span>{match.title}</span>
          {' · '}
          <span>Innings {match.innings}</span>
          {match.target ? <span> · Target {match.target}</span> : null}
          {match.result_text ? <span> · Prev: {match.result_text}</span> : null}
        </div>
        {caughtUpNotice ? (
          <span className="caught-up-chip" role="status">
            {caughtUpNotice}
          </span>
        ) : null}
      </div>

      {connectionState === 'offline' && offlineSavedAt ? (
        <div className="caught-up-chip" style={{ marginBottom: '0.65rem', display: 'inline-block' }}>
          Offline · Saved {new Date(offlineSavedAt).toLocaleTimeString()}
        </div>
      ) : null}

      <div className="score-main-row">
        <div className="team-score-block">
          <span className="batting-team-tag">{match.batting_team}</span>
          <span className="score-digits" aria-live="polite">
            {match.runs}/{match.wickets}
          </span>
        </div>

        <div className="overs-rr-block">
          <div className="metric-item">
            <span className="metric-label">Overs</span>
            <span className="metric-value">
              {match.overs}/{match.overs_per_innings}
            </span>
          </div>
          <div className="metric-item">
            <span className="metric-label">Run Rate</span>
            <span className="metric-value">{match.run_rate.toFixed(2)}</span>
          </div>
          <div className="metric-item">
            <span className="metric-label">Seq</span>
            <span className="metric-value">#{match.seq}</span>
          </div>
        </div>
      </div>

      {reaction === 'wicket' && latestBall?.is_wicket ? (
        <div className="wicket-overlay-banner" role="alert">
          <span>WICKET!</span>
          <span>
            {latestBall.dismissed_batter} ({latestBall.wicket_type}) b {latestBall.bowler}
          </span>
        </div>
      ) : null}

      <div className="latest-ball-strip">
        <div className="latest-ball-headline">
          {latestBall ? (
            <>
              <BallPill ball={latestBall} />
              <strong>
                {latestBall.bowler} to {latestBall.batter}
              </strong>
              <span className="muted-text">{latestBall.factual_label}</span>
            </>
          ) : (
            <span className="muted-text">Waiting for next delivery...</span>
          )}
        </div>

        {latestBall ? (
          <p className="latest-commentary">
            {latestBall.commentary ||
              `${latestBall.batter} faces ${latestBall.bowler} — ${latestBall.factual_label}.`}
          </p>
        ) : null}

        <div className="over-strip" aria-label={`Current over ${currentOverNum}`}>
          <span className="over-label">Over {currentOverNum}:</span>
          {currentOverBalls.length === 0 ? (
            <span className="muted-text">New over starting</span>
          ) : (
            currentOverBalls.map((b) => <BallPill key={b.seq} ball={b} />)
          )}
        </div>
      </div>
    </section>
  );
}
