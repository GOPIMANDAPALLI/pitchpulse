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
    <section className="panel-card" aria-label="Chase and Crease">
      <div className="panel-header">
        <h2 className="panel-eyebrow">
          {match.innings === 2 ? 'CHASE EQUATION' : 'AT THE CREASE'}
        </h2>
        {match.result_text ? (
          <span className="prior-innings-tag">Prev Result: {match.result_text}</span>
        ) : null}
      </div>

      {match.innings === 2 && match.target !== null ? (
        <div className="chase-metrics-grid" style={{ marginBottom: '0.85rem' }}>
          <div className="chase-tile">
            <span className="metric-label">Need</span>
            <strong className="chase-val">
              {runsNeeded === 0 ? 'Won' : `${runsNeeded} runs`}
            </strong>
          </div>
          <div className="chase-tile">
            <span className="metric-label">Balls Left</span>
            <strong className="chase-val">{ballsRemaining}</strong>
          </div>
          <div className="chase-tile">
            <span className="metric-label">Curr RR</span>
            <strong className="chase-val">{match.run_rate.toFixed(2)}</strong>
          </div>
          <div className="chase-tile">
            <span className="metric-label">Req RR</span>
            <strong className="chase-val">{reqRunRate}</strong>
          </div>
        </div>
      ) : (
        <div className="chase-metrics-grid" style={{ marginBottom: '0.85rem' }}>
          <div className="chase-tile">
            <span className="metric-label">Innings</span>
            <strong className="chase-val">1st (Setting)</strong>
          </div>
          <div className="chase-tile">
            <span className="metric-label">Balls Left</span>
            <strong className="chase-val">{ballsRemaining}</strong>
          </div>
          <div className="chase-tile">
            <span className="metric-label">Curr RR</span>
            <strong className="chase-val">{match.run_rate.toFixed(2)}</strong>
          </div>
          <div className="chase-tile">
            <span className="metric-label">Projected</span>
            <strong className="chase-val">
              {Math.round(match.run_rate * match.overs_per_innings)}
            </strong>
          </div>
        </div>
      )}

      <div className="crease-list">
        <div className="crease-row">
          <span className="muted-text">Striker *</span>
          <strong>
            {latestBall ? latestBall.batter : '—'}
            {strikerStat ? ` · ${strikerStat.runs} (${strikerStat.balls})` : ''}
          </strong>
        </div>
        <div className="crease-row">
          <span className="muted-text">Non-Striker</span>
          <strong>
            {latestBall ? latestBall.non_striker : '—'}
            {nonStrikerStat ? ` · ${nonStrikerStat.runs} (${nonStrikerStat.balls})` : ''}
          </strong>
        </div>
        <div className="crease-row">
          <span className="muted-text">Bowler</span>
          <strong>
            {latestBall ? latestBall.bowler : '—'}
            {bowlerStat
              ? ` · ${bowlerStat.wickets}/${bowlerStat.runs} (${bowlerStat.overs})`
              : ''}
          </strong>
        </div>
      </div>
    </section>
  );
}
