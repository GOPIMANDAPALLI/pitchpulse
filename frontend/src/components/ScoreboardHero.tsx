import type { BallEvent, MatchSnapshot } from '../types';
import type { BallAlert, ReactionKind } from '../hooks/useMatchSocket';
import { getBallMarkerLabel } from './BallPill';
import { LivePitchVisual } from './LivePitchVisual';

interface ScoreboardHeroProps {
  match: MatchSnapshot;
  latestBall: BallEvent | null;
  lastFiveBalls: BallEvent[];
  reaction: ReactionKind;
  ballAlert: BallAlert | null;
  hasCompletedOvers: boolean;
  onOpenReplay: () => void;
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
  lastFiveBalls,
  reaction,
  ballAlert,
  hasCompletedOvers,
  onOpenReplay,
  animateSeq,
}: ScoreboardHeroProps) {
  const reactionClass = reaction === 'wicket' ? 'reaction-wicket' : '';

  return (
    <section
      className={`pp-stage-hero ${reactionClass}`}
      aria-label="Live Match Scoreboard"
    >
      <div className="pp-stage-center">
        {ballAlert ? (
          <div
            key={ballAlert.seq}
            className={`pp-ball-alert-overlay is-${ballAlert.kind}`}
            role="status"
            aria-live="polite"
          >
            {ballAlert.label}
          </div>
        ) : null}
        {/* Horizontal Scoreboard: Team A | Score & Overs | Team B */}
        <div className="pp-stage-score-row">
          <div className={`pp-stage-team ${match.batting_team === match.team_a_short ? 'is-batting' : ''}`}>
            <div className="pp-shield-crest" aria-hidden="true">M</div>
            <div className="pp-stage-team-name">
              <span>{match.team_a.split(' ')[0]}</span>
              <span>{match.team_a.split(' ').slice(1).join(' ')}</span>
            </div>
          </div>

          <span className="pp-stage-divider" aria-hidden="true" />

          <div className="pp-stage-score-center">
            <div key={match.seq} className="pp-stage-digits" aria-live="polite">
              {match.runs}/{match.wickets}
            </div>
            <div className="pp-stage-overs">{match.overs} overs</div>
            {reaction === 'wicket' ? (
              <span className="pp-wicket-banner" role="alert">
                WICKET · {latestBall?.dismissed_batter}
              </span>
            ) : null}
          </div>

          <span className="pp-stage-divider" aria-hidden="true" />

          <div className={`pp-stage-team ${match.batting_team === match.team_b_short ? 'is-batting' : ''}`}>
            <div className="pp-shield-crest is-lime" aria-hidden="true">S</div>
            <div className="pp-stage-team-name">
              <span>{match.team_b.split(' ')[0]}</span>
              <span>{match.team_b.split(' ').slice(1).join(' ')}</span>
            </div>
          </div>
        </div>

        {/* Latest Balls + Over Replay Pill */}
        <div className="pp-latest-bar-pill">
          <span className="pp-latest-bar-label">Latest:</span>
          <div className="pp-recent-chips">
            {lastFiveBalls.length === 0 ? (
              <span className="muted-text">Waiting...</span>
            ) : (
              lastFiveBalls.map((b) => (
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
          <span className="pp-chase-sep" aria-hidden="true">|</span>
          <button
            type="button"
            className="pp-over-replay-pill"
            disabled={!hasCompletedOvers}
            onClick={onOpenReplay}
            title={hasCompletedOvers ? 'Open Over Replay' : 'Available after Over 1 completes'}
          >
            <span className="pp-play-dot" aria-hidden="true">▶</span>
            Over Replay
          </button>
        </div>
      </div>

      {/* Transparent 2:3 Pitch Map: right on desktop, beneath score on mobile */}
      <div className="pp-stage-pitch-wrap">
        <LivePitchVisual latestBall={latestBall} />
      </div>
    </section>
  );
}
