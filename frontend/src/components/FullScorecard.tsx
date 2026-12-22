import { useState } from 'react';
import type { MatchSnapshot, ScorecardData } from '../types';

interface FullScorecardProps {
  scorecard: ScorecardData | null;
  match: MatchSnapshot;
}

export function FullScorecard({ scorecard, match }: FullScorecardProps) {
  const [viewMode, setViewMode] = useState<'batting' | 'bowling'>('batting');

  if (!scorecard) {
    return <p className="muted-text" style={{ margin: 0 }}>Loading scorecard...</p>;
  }

  const data = match.innings === 2 ? scorecard.innings_2 : scorecard.innings_1;
  const battingFull =
    data.batting_team === match.team_a_short ? match.team_a : match.team_b;
  const bowlingFull =
    data.batting_team === match.team_a_short ? match.team_b : match.team_a;

  return (
    <section className="pp-scorecard-inner" aria-label="Full Scorecard">
      <div className="pp-sc-tabs">
        <button
          type="button"
          className={`pp-sc-tab ${viewMode === 'batting' ? 'is-active' : ''}`}
          onClick={() => setViewMode('batting')}
        >
          {battingFull} (Batting)
        </button>
        <button
          type="button"
          className={`pp-sc-tab ${viewMode === 'bowling' ? 'is-active' : ''}`}
          onClick={() => setViewMode('bowling')}
        >
          {bowlingFull} (Bowling)
        </button>
      </div>

      {viewMode === 'batting' ? (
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
              {data.batters.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted-text">Innings starting...</td>
                </tr>
              ) : (
                data.batters.map((b) => (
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
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="table-scroll">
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
              {data.bowlers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="muted-text">No overs bowled yet.</td>
                </tr>
              ) : (
                data.bowlers.map((bw) => (
                  <tr key={bw.name}>
                    <td><strong>{bw.name}</strong></td>
                    <td>{bw.overs}</td>
                    <td>{bw.runs}</td>
                    <td><strong>{bw.wickets}</strong></td>
                    <td>{bw.economy.toFixed(2)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <div className="pp-sc-footer">
        <span>Innings {data.innings}</span>
        <span className="pp-chase-sep">|</span>
        <span style={{ color: '#D2FF24', fontWeight: 700 }}>
          Total: {data.runs}/{data.wickets} ({data.overs} overs)
        </span>
        <span className="pp-chase-sep">|</span>
        <span>CRR: {data.run_rate.toFixed(2)}</span>
      </div>
    </section>
  );
}
