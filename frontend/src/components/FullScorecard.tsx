import { useState } from 'react';
import type { ScorecardData } from '../types';

interface FullScorecardProps {
  scorecard: ScorecardData | null;
  currentInnings: number;
}

export function FullScorecard({ scorecard, currentInnings }: FullScorecardProps) {
  const [selectedInnings, setSelectedInnings] = useState<1 | 2>(
    currentInnings === 2 ? 2 : 1,
  );

  if (!scorecard) {
    return null;
  }

  const data = selectedInnings === 1 ? scorecard.innings_1 : scorecard.innings_2;

  return (
    <section className="panel-card" aria-label="Full Scorecard">
      <div className="panel-header">
        <h2 className="panel-eyebrow">FULL SCORECARD</h2>
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          <button
            type="button"
            className={`btn-ghost-sm ${selectedInnings === 1 ? 'is-active-lime' : ''}`}
            onClick={() => setSelectedInnings(1)}
          >
            1st Inn
          </button>
          <button
            type="button"
            className={`btn-ghost-sm ${selectedInnings === 2 ? 'is-active-lime' : ''}`}
            onClick={() => setSelectedInnings(2)}
          >
            2nd Inn
          </button>
        </div>
      </div>

      <p className="muted-text" style={{ marginTop: 0, marginBottom: '0.65rem' }}>
        {data.batting_team}: <strong>{data.runs}/{data.wickets}</strong> ({data.overs} ov · RR {data.run_rate.toFixed(2)})
      </p>

      {data.batters.length === 0 ? (
        <p className="muted-text" style={{ margin: 0 }}>
          Innings has not started yet.
        </p>
      ) : (
        <div className="scorecard-tables">
          <div className="table-scroll">
            <table className="stats-table">
              <thead>
                <tr>
                  <th>Batter</th>
                  <th>R</th>
                  <th>B</th>
                  <th>4s</th>
                  <th>6s</th>
                  <th>SR</th>
                </tr>
              </thead>
              <tbody>
                {data.batters.map((b) => (
                  <tr key={b.name}>
                    <td>
                      <div className="batter-cell-name">{b.name}</div>
                      <div className="batter-cell-dismissal">{b.dismissal}</div>
                    </td>
                    <td><strong>{b.runs}</strong></td>
                    <td>{b.balls}</td>
                    <td>{b.fours}</td>
                    <td>{b.sixes}</td>
                    <td>{b.strike_rate.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {data.bowlers.length > 0 ? (
            <div className="table-scroll" style={{ marginTop: '0.75rem' }}>
              <table className="stats-table">
                <thead>
                  <tr>
                    <th>Bowler</th>
                    <th>O</th>
                    <th>R</th>
                    <th>W</th>
                    <th>Econ</th>
                  </tr>
                </thead>
                <tbody>
                  {data.bowlers.map((bw) => (
                    <tr key={bw.name}>
                      <td><strong>{bw.name}</strong></td>
                      <td>{bw.overs}</td>
                      <td>{bw.runs}</td>
                      <td><strong>{bw.wickets}</strong></td>
                      <td>{bw.economy.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
