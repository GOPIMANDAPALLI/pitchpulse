import { useMemo } from 'react';
import type { BallEvent, MatchSnapshot } from '../types';
import { getBallMarkerLabel } from './BallPill';

interface MatchTimelineProps {
  match: MatchSnapshot;
  balls: BallEvent[];
  onOpenReplay: (overNum?: number) => void;
  hasCompletedOvers: boolean;
}

export function MatchTimeline({
  match,
  balls,
  onOpenReplay,
  hasCompletedOvers,
}: MatchTimelineProps) {
  const currentOverNum = Math.floor(match.legal_balls / 6) + 1;

  const currentInningsBalls = useMemo(
    () =>
      balls
        .filter((b) => b.game_id === match.game_id && b.innings === match.innings)
        .sort((a, b) => a.seq - b.seq),
    [balls, match.game_id, match.innings],
  );

  const currentOverBalls = useMemo(
    () => currentInningsBalls.filter((b) => b.over === currentOverNum),
    [currentInningsBalls, currentOverNum],
  );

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

  const latestSeq =
    currentOverBalls.length > 0
      ? currentOverBalls[currentOverBalls.length - 1].seq
      : null;

  return (
    <section className="panel-card timeline-card" aria-label="Match Timeline">
      <div className="panel-header">
        <h2 className="panel-eyebrow">MATCH TIMELINE</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          {hasCompletedOvers ? (
            <button
              type="button"
              className="btn-replay-inline"
              onClick={() => onOpenReplay()}
            >
              Over Replay
            </button>
          ) : null}
          <span className="timeline-live-tag">
            <span className="live-dot-lime" aria-hidden="true" />
            LIVE
          </span>
        </div>
      </div>

      <div className="over-timeline-track">
        <div className="over-timeline-line" aria-hidden="true" />
        <div className="over-timeline-nodes">
          {currentOverBalls.length === 0 ? (
            <span className="muted-text" style={{ padding: '0.65rem 0' }}>
              Over {currentOverNum} starting...
            </span>
          ) : (
            currentOverBalls.map((b) => {
              const isLatest = b.seq === latestSeq;
              return (
                <div
                  key={b.seq}
                  className={`over-ball-node ${isLatest ? 'is-latest' : ''} ${
                    b.is_wicket ? 'is-wicket' : b.batter_runs >= 4 ? 'is-boundary' : ''
                  }`}
                >
                  <span className="over-ball-label">
                    {b.over - 1}.{b.ball_in_over}
                  </span>
                  <span className="over-ball-circle">
                    {getBallMarkerLabel(b)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="timeline-footer-row">
        <div className="timeline-summary-text">
          <span>Overs: <strong>{match.overs}</strong></span>
          <span className="strip-sep">|</span>
          <span>Runs: <strong>{match.runs}</strong></span>
          <span className="strip-sep">|</span>
          <span>Wickets: <strong>{match.wickets}</strong></span>
        </div>

        {completedOvers.length > 0 ? (
          <div className="completed-overs-chips">
            {completedOvers.map((ov) => (
              <button
                key={ov}
                type="button"
                className="btn-ghost-sm"
                onClick={() => onOpenReplay(ov)}
                title={`Replay Over ${ov}`}
              >
                Ov {ov}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
