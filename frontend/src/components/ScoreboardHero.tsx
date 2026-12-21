import type { BallEvent, MatchSnapshot, ScorecardData } from '../types';
import type { ConnectionState, ReactionKind } from '../hooks/useMatchSocket';
import { BallPill } from './BallPill';

interface ScoreboardHeroProps {
  match: MatchSnapshot;
  latestBall: BallEvent | null;
  currentOverBalls: BallEvent[];
  scorecard: ScorecardData | null;
  reaction: ReactionKind;
  connectionState: ConnectionState;
  caughtUpNotice: string | null;
  offlineSavedAt: string | null;
}

export function ScoreboardHero({
  match,
  latestBall,
  currentOverBalls,
  scorecard,
  reaction,
  connectionState,
  caughtUpNotice,
  offlineSavedAt,
}: ScoreboardHeroProps) {
  const reactionClass =
    reaction === 'four'
      ? 'reaction-four'
      : reaction === 'six'
        ? 'reaction-six'
        : reaction === 'wicket'
          ? 'reaction-wicket'
          : '';

  const currentOverNum = Math.floor(match.legal_balls / 6) + 1;
  const maxBalls = match.overs_per_innings * 6;
  const ballsRemaining = Math.max(0, maxBalls - match.legal_balls);
  const runsNeeded =
    match.innings === 2 && match.target !== null
      ? Math.max(0, match.target - match.runs)
      : null;

  // Dynamic momentum / win probability from live match state
  let mumWinPct = 50;
  if (match.innings === 1) {
    const par = match.overs_per_innings * 8.5;
    const projected = match.legal_balls > 0 ? match.run_rate * match.overs_per_innings : par;
    const raw = 50 + (projected - par) * 1.4 - match.wickets * 4;
    mumWinPct = Math.max(15, Math.min(85, Math.round(raw)));
    if (match.batting_team !== match.team_a_short) mumWinPct = 100 - mumWinPct;
  } else if (match.target !== null && runsNeeded !== null) {
    const reqRr = ballsRemaining > 0 ? (runsNeeded * 6) / ballsRemaining : 99;
    const rawBatting =
      runsNeeded === 0
        ? 99
        : ballsRemaining === 0
          ? 1
          : Math.max(8, Math.min(92, Math.round(62 - (reqRr - 8.5) * 4.5 - match.wickets * 5)));
    mumWinPct = match.batting_team === match.team_a_short ? rawBatting : 100 - rawBatting;
  }
  const sydWinPct = 100 - mumWinPct;

  const inn1 = scorecard?.innings_1;

  return (
    <section
      className={`ipl-hero ${reactionClass}`}
      aria-label="Live Match Scoreboard"
    >
      <div className="ipl-hero-photo" aria-hidden="true" />
      <div className="ipl-hero-gradient" aria-hidden="true" />

      <div className="ipl-hero-inner">
        <div className="ipl-hero-topbar">
          <div className="ipl-badges-left">
            <span className="ipl-live-chip">
              <span className="ipl-live-dot" aria-hidden="true" />
              LIVE · DEMO T20
            </span>
            <span className="ipl-venue-chip">
              Innings {match.innings} · {match.venue}
            </span>
          </div>
          <div className="ipl-badges-right">
            {caughtUpNotice ? (
              <span className="pro-notice-pill" role="status">
                {caughtUpNotice}
              </span>
            ) : null}
            {connectionState === 'offline' && offlineSavedAt ? (
              <span className="pro-notice-pill">
                Offline · {new Date(offlineSavedAt).toLocaleTimeString()}
              </span>
            ) : null}
          </div>
        </div>

        {/* Dual-Team Broadcast Scoreboard */}
        <div className="ipl-scoreboard-row">
          {/* Team A (MUM) */}
          <div className={`ipl-team-block ${match.batting_team === match.team_a_short ? 'is-active' : ''}`}>
            <div className="ipl-crest crest-mum" aria-hidden="true">MUM</div>
            <div className="ipl-team-info">
              <div className="ipl-team-name">
                {match.team_a}
                {match.batting_team === match.team_a_short ? (
                  <span className="ipl-bat-pill">BATTING</span>
                ) : null}
              </div>
              <div className="ipl-team-score">
                {match.batting_team === match.team_a_short ? (
                  <>
                    <span className="ipl-digits" aria-live="polite">
                      {match.runs}/{match.wickets}
                    </span>
                    <span className="ipl-overs">
                      ({match.overs}/{match.overs_per_innings} ov)
                    </span>
                  </>
                ) : inn1 && inn1.runs > 0 ? (
                  <>
                    <span className="ipl-digits-sub">
                      {inn1.runs}/{inn1.wickets}
                    </span>
                    <span className="ipl-overs">({inn1.overs} ov)</span>
                  </>
                ) : (
                  <span className="ipl-overs">Bowling</span>
                )}
              </div>
            </div>
          </div>

          {/* Center Match Status */}
          <div className="ipl-center-status">
            <span className="ipl-rr-pill">CRR {match.run_rate.toFixed(2)}</span>
            {match.innings === 2 && match.target !== null ? (
              <div className="ipl-chase-call">
                {runsNeeded === 0
                  ? `${match.batting_team} won!`
                  : `Need ${runsNeeded} off ${ballsRemaining}b`}
              </div>
            ) : (
              <div className="ipl-chase-call">
                {match.result_text ? `Prev: ${match.result_text}` : '1st Innings'}
              </div>
            )}
            {reaction === 'six' ? (
              <span className="pro-event-badge is-six" role="status">MAXIMUM · 6</span>
            ) : reaction === 'four' ? (
              <span className="pro-event-badge is-four" role="status">FOUR · 4</span>
            ) : reaction === 'wicket' ? (
              <span className="pro-event-badge is-wicket" role="alert">WICKET!</span>
            ) : null}
          </div>

          {/* Team B (SYD) */}
          <div className={`ipl-team-block ipl-team-right ${match.batting_team === match.team_b_short ? 'is-active' : ''}`}>
            <div className="ipl-team-info" style={{ alignItems: 'flex-end', textAlign: 'right' }}>
              <div className="ipl-team-name">
                {match.batting_team === match.team_b_short ? (
                  <span className="ipl-bat-pill ipl-bat-gold">BATTING</span>
                ) : null}
                {match.team_b}
              </div>
              <div className="ipl-team-score">
                {match.batting_team === match.team_b_short ? (
                  <>
                    <span className="ipl-digits" aria-live="polite">
                      {match.runs}/{match.wickets}
                    </span>
                    <span className="ipl-overs">
                      ({match.overs}/{match.overs_per_innings} ov)
                    </span>
                  </>
                ) : match.target ? (
                  <span className="ipl-overs">Target {match.target}</span>
                ) : (
                  <span className="ipl-overs">Yet to bat</span>
                )}
              </div>
            </div>
            <div className="ipl-crest crest-syd" aria-hidden="true">SYD</div>
          </div>
        </div>

        {/* Live Win Probability Bar */}
        <div className="ipl-winbar-wrap" aria-label="Live Win Probability">
          <div className="ipl-winbar-labels">
            <span>{match.team_a_short} {mumWinPct}%</span>
            <span className="muted-text" style={{ fontSize: '0.7rem' }}>WIN PROBABILITY</span>
            <span>{sydWinPct}% {match.team_b_short}</span>
          </div>
          <div className="ipl-winbar-track">
            <div className="ipl-winbar-mum" style={{ width: `${mumWinPct}%` }} />
            <div className="ipl-winbar-syd" style={{ width: `${sydWinPct}%` }} />
          </div>
        </div>

        {/* Over Strip + Latest Ball Ticker */}
        <div className="ipl-bottom-strip">
          <div className="ipl-over-strip" aria-label={`Current over ${currentOverNum}`}>
            <span className="ipl-over-label">OVER {currentOverNum}</span>
            <div className="pro-over-pills">
              {currentOverBalls.length === 0 ? (
                <span className="muted-text">New over starting...</span>
              ) : (
                currentOverBalls.map((b) => <BallPill key={b.seq} ball={b} />)
              )}
            </div>
          </div>

          <div className="ipl-latest-ticker">
            {latestBall ? (
              <span>
                <strong>{latestBall.bowler} to {latestBall.batter}:</strong>{' '}
                {latestBall.commentary || latestBall.factual_label}
              </span>
            ) : (
              <span className="muted-text">Waiting for next delivery...</span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
