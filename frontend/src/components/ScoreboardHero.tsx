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
      className={`scoreboard-hero ${reactionClass}`}
      aria-label="Live Match Scoreboard"
    >
      <div className="hero-top-row">
        <div className="hero-badges">
          <span className="demo-badge">DEMO MATCH · LIVE SIM</span>
          <span className="innings-badge">
            {match.innings === 1 ? '1st Innings' : '2nd Innings'}
          </span>
          {match.target ? (
            <span className="target-badge">
              Target {match.target}
              {runsNeeded !== null && runsNeeded > 0
                ? ` · Need ${runsNeeded} off ${ballsRemaining}b`
                : ''}
            </span>
          ) : null}
        </div>

        <div className="hero-status-right">
          {caughtUpNotice ? (
            <span className="caught-up-chip" role="status">
              {caughtUpNotice}
            </span>
          ) : null}
          {connectionState === 'offline' && offlineSavedAt ? (
            <span className="caught-up-chip">
              Offline · {new Date(offlineSavedAt).toLocaleTimeString()}
            </span>
          ) : null}
        </div>
      </div>

      <div className="hero-teams-row">
        <div className="teams-matchup">
          <span className={`team-chip ${match.batting_team === match.team_a_short ? 'is-batting' : ''}`}>
            {match.team_a_short}
          </span>
          <span className="vs-divider">vs</span>
          <span className={`team-chip ${match.batting_team === match.team_b_short ? 'is-batting' : ''}`}>
            {match.team_b_short}
          </span>
          <span className="match-venue-inline">{match.venue}</span>
        </div>
        {match.result_text ? (
          <span className="prev-result-pill">Prev: {match.result_text}</span>
        ) : null}
      </div>

      <div className="score-main-row">
        <div className="team-score-block">
          <span className="batting-team-tag">{match.batting_team}</span>
          <span className="score-digits" aria-live="polite">
            {match.runs}/{match.wickets}
          </span>
          {reaction === 'six' ? (
            <span className="reaction-badge six-badge" role="status">
              SIX! +6
            </span>
          ) : reaction === 'four' ? (
            <span className="reaction-badge four-badge" role="status">
              FOUR! +4
            </span>
          ) : null}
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

      <div className="current-over-hero-row" aria-label={`Current over ${currentOverNum}`}>
        <span className="over-label">Over {currentOverNum}:</span>
        <div className="over-pills-wrap">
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
