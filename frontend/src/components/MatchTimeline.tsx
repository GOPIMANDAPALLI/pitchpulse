import { useMemo } from 'react';
import type { BallEvent, MatchSnapshot } from '../types';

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
  const maxBalls = match.overs_per_innings * 6;
  const ballsRemaining = Math.max(0, maxBalls - match.legal_balls);
  const runsNeeded =
    match.innings === 2 && match.target !== null
      ? Math.max(0, match.target - match.runs)
      : null;

  // Dynamic momentum / win probability from live match state
  let mumPct = 50;
  if (match.innings === 1) {
    const par = match.overs_per_innings * 8.5;
    const projected = match.legal_balls > 0 ? match.run_rate * match.overs_per_innings : par;
    const raw = 50 + (projected - par) * 1.4 - match.wickets * 4;
    mumPct = Math.max(15, Math.min(85, Math.round(raw)));
    if (match.batting_team !== match.team_a_short) mumPct = 100 - mumPct;
  } else if (match.target !== null && runsNeeded !== null) {
    const reqRr = ballsRemaining > 0 ? (runsNeeded * 6) / ballsRemaining : 99;
    const rawBat =
      runsNeeded === 0
        ? 99
        : ballsRemaining === 0
          ? 1
          : Math.max(8, Math.min(92, Math.round(62 - (reqRr - 8.5) * 4.5 - match.wickets * 5)));
    mumPct = match.batting_team === match.team_a_short ? rawBat : 100 - rawBat;
  }
  const sydPct = 100 - mumPct;

  const currentInningsBalls = useMemo(
    () =>
      balls
        .filter((b) => b.game_id === match.game_id && b.innings === match.innings)
        .sort((a, b) => a.seq - b.seq),
    [balls, match.game_id, match.innings],
  );

  const milestones = useMemo(() => {
    const items: Array<{ label: string; score: string; overNum?: number; active?: boolean }> = [
      { label: '0 OV', score: '0/0' },
    ];
    const byOver = new Map<number, BallEvent>();
    for (const b of currentInningsBalls) {
      if (b.is_legal && b.score.legal_balls % 6 === 0) {
        byOver.set(b.over, b);
      }
    }
    for (const ov of Array.from(byOver.keys()).sort((a, b) => a - b)) {
      const b = byOver.get(ov)!;
      items.push({
        label: `${ov} OV`,
        score: `${b.score.runs}/${b.score.wickets}`,
        overNum: ov,
      });
    }
    if (match.legal_balls % 6 !== 0) {
      items.push({
        label: `${match.overs} OV`,
        score: `${match.runs}/${match.wickets}`,
        active: true,
      });
    } else if (items.length > 1) {
      items[items.length - 1].active = true;
    } else {
      items[0].active = true;
    }
    return items;
  }, [currentInningsBalls, match.legal_balls, match.overs, match.runs, match.wickets]);

  return (
    <section className="pp-timeline-panel" aria-label="Match Timeline and Replay">
      <div className="pp-timeline-top">
        <button
          type="button"
          className="pp-replay-btn"
          onClick={() => onOpenReplay()}
          disabled={!hasCompletedOvers}
          title={hasCompletedOvers ? 'Open Over Replay' : 'Available after Over 1 completes'}
        >
          <span className="pp-play-circle" aria-hidden="true">▶</span>
          OVER REPLAY
        </button>

        <div className="pp-winbar-block">
          <div className="pp-winbar-team">
            <strong className="pp-win-pct">{mumPct}%</strong>
            <span className="pp-win-name">{match.team_a.toUpperCase()}</span>
          </div>
          <div className="pp-winbar-track" aria-label="Live momentum bar">
            <div className="pp-winbar-fill" style={{ width: `${mumPct}%` }} />
          </div>
          <div className="pp-winbar-team" style={{ textAlign: 'right' }}>
            <strong className="pp-win-pct">{sydPct}%</strong>
            <span className="pp-win-name">{match.team_b.toUpperCase()}</span>
          </div>
        </div>
      </div>

      {/* Actual Over-End Score Milestones */}
      <div className="pp-milestones-row" aria-label="Over Milestones">
        {milestones.map((m) => (
          <button
            key={m.label}
            type="button"
            disabled={!m.overNum}
            onClick={() => m.overNum && onOpenReplay(m.overNum)}
            className={`pp-milestone-chip ${m.active ? 'is-active' : ''} ${m.overNum ? 'is-clickable' : ''}`}
          >
            <span className="pp-ms-ov">{m.label}</span>
            <strong className="pp-ms-sc">{m.score}</strong>
          </button>
        ))}
      </div>
    </section>
  );
}
