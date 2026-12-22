import type { BallEvent, MatchSnapshot, ScorecardData } from '../types';

interface ChaseAndCreasePanelProps {
  match: MatchSnapshot;
  latestBall: BallEvent | null;
  scorecard: ScorecardData | null;
}

export function ChaseAndCreasePanel({
  match,
  latestBall,
  scorecard,
}: ChaseAndCreasePanelProps) {
  const maxBalls = match.overs_per_innings * 6;
  const ballsRemaining = Math.max(0, maxBalls - match.legal_balls);
  const runsNeeded =
    match.innings === 2 && match.target !== null
      ? Math.max(0, match.target - match.runs)
      : null;

  const reqRunRate =
    runsNeeded !== null && runsNeeded > 0 && ballsRemaining > 0
      ? ((runsNeeded * 6) / ballsRemaining).toFixed(2)
      : '—';

  // Grounded heuristic Win estimate from current innings state (unavailable before live play or without target in 2nd innings)
  const hasWinEstimateInputs =
    match.overs_per_innings > 0 &&
    (match.innings === 2
      ? match.target !== null
      : match.legal_balls > 0 || match.runs > 0 || match.wickets > 0);

  let winPct = 50;
  if (hasWinEstimateInputs) {
    if (match.innings === 2 && match.target !== null) {
      if (runsNeeded !== null && runsNeeded <= 0) {
        winPct = 100;
      } else if (ballsRemaining <= 0 || match.wickets >= 10) {
        winPct = 0;
      } else if (runsNeeded !== null) {
        const rrr = (runsNeeded * 6) / ballsRemaining;
        const rateDiff = 10.0 - rrr;
        const wicketBonus = (10 - match.wickets - 6) * 3.5;
        const finishBonus = ballsRemaining <= 6 && runsNeeded <= 10 ? 8 : 0;
        winPct = Math.round(Math.min(96, Math.max(4, 50 + rateDiff * 4.5 + wicketBonus + finishBonus)));
      }
    } else if (match.legal_balls > 0) {
      const par = match.overs_per_innings * 9.5;
      const projected = match.run_rate * match.overs_per_innings;
      const wicketsFactor = (5 - match.wickets) * 3;
      const edge = (projected - par) * 1.4 + (wicketsFactor - 9) * 1.5;
      winPct = Math.round(Math.min(88, Math.max(12, 50 + edge)));
    }
  }
  const lossPct = 100 - winPct;

  const activeInn =
    scorecard && (match.innings === 1 ? scorecard.innings_1 : scorecard.innings_2);
  const strikerStat =
    latestBall && activeInn
      ? activeInn.batters.find((b) => b.name === latestBall.batter)
      : null;
  const nonStrikerStat =
    latestBall && activeInn
      ? activeInn.batters.find((b) => b.name === latestBall.non_striker)
      : null;
  const bowlerStat =
    latestBall && activeInn
      ? activeInn.bowlers.find((bw) => bw.name === latestBall.bowler)
      : null;

  return (
    <section className="card pp-live-subpanel" aria-label="At the Crease and Chase">
      <div className="card-title-row">
        <h2 className="card-title">At the Crease &amp; Chase</h2>
        {match.result_text ? (
          <span className="muted-text">Prev: {match.result_text}</span>
        ) : null}
      </div>

      {/* Three compact rows: Striker, Non-striker, Current bowler */}
      <div className="crease-list" style={{ marginBottom: '0.75rem' }}>
        <div className="crease-row">
          <span className="muted-text">Striker *</span>
          <strong>
            {latestBall ? latestBall.batter : '—'}
            {strikerStat ? ` · ${strikerStat.runs} (${strikerStat.balls})` : ''}
          </strong>
        </div>
        <div className="crease-row">
          <span className="muted-text">Non-striker</span>
          <strong>
            {latestBall ? latestBall.non_striker : '—'}
            {nonStrikerStat ? ` · ${nonStrikerStat.runs} (${nonStrikerStat.balls})` : ''}
          </strong>
        </div>
        <div className="crease-row">
          <span className="muted-text">Current bowler</span>
          <strong>
            {latestBall ? latestBall.bowler : '—'}
            {bowlerStat
              ? ` · ${bowlerStat.wickets}/${bowlerStat.runs} (${bowlerStat.overs})`
              : ''}
          </strong>
        </div>
      </div>

      {/* Under those rows: Chase equation (2nd inn) or CRR & Projected total (1st inn) */}
      {match.innings === 2 && match.target !== null ? (
        <div className="chase-metrics-grid pp-chase-compact">
          <div className="chase-tile">
            <span className="metric-label">Runs Needed</span>
            <strong className="chase-val">
              {runsNeeded === 0 ? 'Won' : runsNeeded}
            </strong>
          </div>
          <div className="chase-tile">
            <span className="metric-label">Balls Left</span>
            <strong className="chase-val">{ballsRemaining}</strong>
          </div>
          <div className="chase-tile">
            <span className="metric-label">Req RR</span>
            <strong className="chase-val">{reqRunRate}</strong>
          </div>
        </div>
      ) : (
        <div className="chase-metrics-grid pp-chase-compact-2">
          <div className="chase-tile">
            <span className="metric-label">Current RR</span>
            <strong className="chase-val">{match.run_rate.toFixed(2)}</strong>
          </div>
          <div className="chase-tile">
            <span className="metric-label">Projected Total</span>
            <strong className="chase-val">
              {Math.round(match.run_rate * match.overs_per_innings)}
            </strong>
          </div>
        </div>
      )}

      {/* Win estimate (heuristic) */}
      <div className="pp-win-prob-box" aria-label="Live win estimate">
        {hasWinEstimateInputs ? (
          <>
            <div className="pp-win-prob-header">
              <span className="muted-text">Win estimate</span>
              <span style={{ color: 'var(--lime)' }}>
                {match.batting_team} {winPct}% · {match.bowling_team} {lossPct}%
              </span>
            </div>
            <div
              className="pp-win-prob-bar"
              role="progressbar"
              aria-label="Win estimate"
              aria-valuenow={winPct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="pp-win-prob-fill-win" style={{ width: `${winPct}%` }} />
              <div className="pp-win-prob-fill-loss" style={{ width: `${lossPct}%` }} />
            </div>
          </>
        ) : (
          <div className="pp-win-prob-header" style={{ marginBottom: 0 }}>
            <span className="muted-text">Win estimate</span>
            <span className="muted-text">Unavailable until first ball</span>
          </div>
        )}
      </div>
    </section>
  );
}
