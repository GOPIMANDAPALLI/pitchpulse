import { useMemo } from 'react';
import type { BallEvent, MatchSnapshot } from '../types';

interface MatchTimelineProps {
  match: MatchSnapshot;
  balls: BallEvent[];
  onOpenReplay: (overNum?: number) => void;
  hasCompletedOvers: boolean;
}

interface Milestone {
  label: string;
  score: string;
  overNum?: number;
  active?: boolean;
  isTarget?: boolean;
}

export function MatchTimeline({
  match,
  balls,
  onOpenReplay,
  hasCompletedOvers,
}: MatchTimelineProps) {
  const currentInningsBalls = useMemo(
    () =>
      balls
        .filter((b) => b.game_id === match.game_id && b.innings === match.innings)
        .sort((a, b) => a.seq - b.seq),
    [balls, match.game_id, match.innings],
  );

  const priorInningsSummary = useMemo(() => {
    if (match.innings !== 2) return null;
    const firstBalls = balls.filter(
      (b) => b.game_id === match.game_id && b.innings === 1,
    );
    if (firstBalls.length === 0) return null;
    const last = firstBalls[firstBalls.length - 1];
    return `${last.batting_team} ${last.score.runs}/${last.score.wickets} (${last.score.overs} ov)`;
  }, [balls, match.game_id, match.innings]);

  const milestones = useMemo<Milestone[]>(() => {
    const items: Milestone[] = [{ label: '0 OV', score: '0/0' }];
    const byOver = new Map<number, BallEvent>();
    for (const b of currentInningsBalls) {
      if (b.is_legal && b.score.legal_balls % 6 === 0) {
        byOver.set(b.over, b);
      }
    }
    const completedOvers = Array.from(byOver.keys()).sort((a, b) => a - b);
    for (const ov of completedOvers) {
      const b = byOver.get(ov)!;
      items.push({
        label: `${ov} OV`,
        score: `${b.score.runs}/${b.score.wickets}`,
        overNum: ov,
      });
    }

    const isMidOver = match.legal_balls % 6 !== 0;
    if (isMidOver || match.legal_balls === 0) {
      if (match.legal_balls > 0) {
        items.push({
          label: `${match.overs} OV`,
          score: `${match.runs}/${match.wickets}`,
          active: true,
        });
      } else {
        items[0].active = true;
      }
    } else if (items.length > 1) {
      items[items.length - 1].active = true;
    }

    if (match.innings === 2 && match.target !== null) {
      items.push({
        label: 'TARGET',
        score: String(match.target),
        isTarget: true,
      });
    }

    return items;
  }, [currentInningsBalls, match.innings, match.legal_balls, match.overs, match.runs, match.target, match.wickets]);

  const maxLegal = Math.max(1, match.overs_per_innings * 6);
  const progressPct = Math.min(100, Math.round((match.legal_balls / maxLegal) * 100));

  return (
    <section className="timeline-section" aria-label="Match Timeline">
      <div className="timeline-heading-row">
        <div className="timeline-title-group">
          <h2 className="panel-eyebrow">MATCH TIMELINE</h2>
          <button
            type="button"
            className="btn-replay-lime"
            onClick={() => onOpenReplay()}
            disabled={!hasCompletedOvers}
            title={hasCompletedOvers ? 'Open Over Replay' : 'Available after Over 1 completes'}
          >
            <span aria-hidden="true">▶</span> Over Replay
          </button>
          {priorInningsSummary ? (
            <span className="prior-innings-tag">1st Inn: {priorInningsSummary}</span>
          ) : null}
        </div>
      </div>

      <div className="timeline-track-wrap">
        <div className="timeline-rail" aria-hidden="true">
          <div className="timeline-rail-dashed" />
          <div className="timeline-progress" style={{ width: `${progressPct}%` }} />
        </div>
        <div className="timeline-nodes">
          {milestones.map((m) => (
            <button
              key={m.label}
              type="button"
              disabled={!m.overNum}
              onClick={() => m.overNum && onOpenReplay(m.overNum)}
              className={`timeline-node ${m.active ? 'is-active' : ''} ${m.isTarget ? 'is-target' : ''} ${m.overNum ? 'is-clickable' : ''}`}
              title={m.overNum ? `Replay Over ${m.overNum}` : undefined}
            >
              <span className="timeline-dot" aria-hidden="true" />
              <span className="timeline-ov">{m.label}</span>
              <span className="timeline-score">{m.score}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
