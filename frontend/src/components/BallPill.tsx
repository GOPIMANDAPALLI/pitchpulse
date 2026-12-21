import type { BallEvent } from '../types';

export function getBallPillClass(ball: BallEvent): string {
  if (ball.is_wicket) return 'ball-pill is-wicket';
  if (ball.batter_runs === 6) return 'ball-pill is-six';
  if (ball.batter_runs === 4) return 'ball-pill is-four';
  if (!ball.is_legal || ball.extra_type !== 'none') return 'ball-pill is-extra';
  return 'ball-pill';
}

export function getBallMarkerLabel(ball: BallEvent): string {
  if (ball.is_wicket) return 'W';
  if (ball.extra_type === 'wide') return ball.total_runs > 1 ? `${ball.total_runs}WD` : 'WD';
  if (ball.extra_type === 'noball') return ball.total_runs > 1 ? `${ball.total_runs}NB` : 'NB';
  return String(ball.batter_runs);
}

export function BallPill({ ball }: { ball: BallEvent }) {
  return (
    <span className={getBallPillClass(ball)} title={ball.factual_label}>
      {getBallMarkerLabel(ball)}
    </span>
  );
}
