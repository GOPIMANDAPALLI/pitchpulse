import { useEffect, useMemo, useState } from 'react';
import type { BallEvent } from '../types';
import { BallPill } from './BallPill';

interface OverReplayPanelProps {
  balls: BallEvent[];
  currentGameId: string;
  currentInnings: number;
  selectedOver: number | null;
  onSelectOver: (over: number | null) => void;
}

export function OverReplayPanel({
  balls,
  currentGameId,
  currentInnings,
  selectedOver,
  onSelectOver,
}: OverReplayPanelProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [autoplaying, setAutoplaying] = useState(false);

  const inningsBalls = useMemo(
    () =>
      balls.filter(
        (b) => b.game_id === currentGameId && b.innings === currentInnings,
      ),
    [balls, currentGameId, currentInnings],
  );

  const completedOvers = useMemo(() => {
    const counts = new Map<number, number>();
    for (const b of inningsBalls) {
      if (b.is_legal) {
        counts.set(b.over, (counts.get(b.over) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .filter(([, legalCount]) => legalCount >= 6)
      .map(([overNum]) => overNum)
      .sort((a, b) => a - b);
  }, [inningsBalls]);

  const overBalls = useMemo(() => {
    if (selectedOver === null) return [];
    return inningsBalls
      .filter((b) => b.over === selectedOver)
      .sort((a, b) => a.seq - b.seq);
  }, [inningsBalls, selectedOver]);

  useEffect(() => {
    setStepIdx(0);
    setAutoplaying(false);
  }, [selectedOver]);

  useEffect(() => {
    if (!autoplaying || overBalls.length === 0) return;
    const timer = window.setInterval(() => {
      setStepIdx((prev) => {
        if (prev >= overBalls.length - 1) {
          setAutoplaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1100);
    return () => window.clearInterval(timer);
  }, [autoplaying, overBalls.length]);

  if (completedOvers.length === 0 && selectedOver === null) {
    return null;
  }

  const activeBall = overBalls[stepIdx] || null;

  return (
    <section className="card" aria-label="Over Replay">
      <div className="card-title-row">
        <h2 className="card-title">Over Replay</h2>
        {selectedOver !== null ? (
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => onSelectOver(null)}
          >
            Back to live
          </button>
        ) : null}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.75rem' }}>
        {completedOvers.map((ov) => (
          <button
            key={ov}
            type="button"
            className={`btn btn-sm ${selectedOver === ov ? 'btn-primary' : ''}`}
            onClick={() => onSelectOver(ov)}
          >
            Over {ov}
          </button>
        ))}
      </div>

      {activeBall ? (
        <div
          style={{
            background: 'rgba(8, 11, 16, 0.7)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '10px',
            padding: '0.85rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.6rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <BallPill ball={activeBall} />
              <strong>
                Over {activeBall.over}.{activeBall.ball_in_over} · {activeBall.batter}
              </strong>
            </div>
            <span className="muted-text" style={{ fontVariantNumeric: 'tabular-nums' }}>
              Score: {activeBall.score.runs}/{activeBall.score.wickets} ({activeBall.score.overs})
            </span>
          </div>

          <p className="latest-commentary">
            {activeBall.commentary || `${activeBall.bowler} to ${activeBall.batter}: ${activeBall.factual_label}`}
          </p>

          {activeBall.trajectory ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
              <svg
                width="76"
                height="76"
                viewBox="0 0 80 80"
                aria-label={`Shot trajectory to ${activeBall.trajectory.zone}`}
              >
                <circle cx="40" cy="40" r="34" fill="#0f172a" stroke="#334155" strokeWidth="1.5" />
                <line
                  x1="40"
                  y1="40"
                  x2={40 + Math.cos((activeBall.trajectory.angle_deg * Math.PI) / 180) * 30}
                  y2={40 + Math.sin((activeBall.trajectory.angle_deg * Math.PI) / 180) * 30}
                  stroke="#38bdf8"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx="40" cy="40" r="3" fill="#f1f5f9" />
              </svg>
              <span className="muted-text">
                Shot zone: {activeBall.trajectory.zone} ({activeBall.trajectory.distance_m}m)
              </span>
            </div>
          ) : null}

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              className="btn btn-sm"
              disabled={stepIdx <= 0}
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            >
              Prev
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={stepIdx >= overBalls.length - 1}
              onClick={() => setStepIdx((i) => Math.min(overBalls.length - 1, i + 1))}
            >
              Next
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                if (stepIdx >= overBalls.length - 1) setStepIdx(0);
                setAutoplaying((a) => !a);
              }}
            >
              {autoplaying ? 'Pause' : 'Autoplay'}
            </button>
            <span className="muted-text" style={{ marginLeft: 'auto' }}>
              Ball {stepIdx + 1} of {overBalls.length}
            </span>
          </div>
        </div>
      ) : null}
    </section>
  );
}
