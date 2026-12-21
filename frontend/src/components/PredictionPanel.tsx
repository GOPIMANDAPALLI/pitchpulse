import { useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../api';
import type {
  BallEvent,
  Bucket,
  LeaderboardEntry,
  MatchSnapshot,
  PredictionRecord,
  User,
} from '../types';

interface PredictionPanelProps {
  match: MatchSnapshot;
  balls: BallEvent[];
  standings: LeaderboardEntry[];
  user: User | null;
  token: string | null;
  onOpenAuth: () => void;
  showLeaderboardByDefault?: boolean;
}

const BUCKET_OPTIONS: Array<{ value: Bucket; label: string }> = [
  { value: '0-5', label: '0–5' },
  { value: '6-10', label: '6–10' },
  { value: '11+', label: '11+' },
];

export function PredictionPanel({
  match,
  balls,
  standings,
  user,
  token,
  onOpenAuth,
  showLeaderboardByDefault = false,
}: PredictionPanelProps) {
  const [myPredictions, setMyPredictions] = useState<PredictionRecord[]>([]);
  const [pendingBucket, setPendingBucket] = useState<Bucket | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showLeaderboard, setShowLeaderboard] = useState(showLeaderboardByDefault);

  const currentOver = Math.floor(match.legal_balls / 6) + 1;
  const currentOverHasBall = useMemo(
    () =>
      balls.some(
        (b) =>
          b.game_id === match.game_id &&
          b.innings === match.innings &&
          b.over === currentOver,
      ),
    [balls, match.game_id, match.innings, currentOver],
  );

  const targetOver = currentOverHasBall
    ? Math.min(currentOver + 1, match.overs_per_innings)
    : currentOver;

  const isTargetLocked = useMemo(
    () =>
      balls.some(
        (b) =>
          b.game_id === match.game_id &&
          b.innings === match.innings &&
          b.over === targetOver,
      ),
    [balls, match.game_id, match.innings, targetOver],
  );

  useEffect(() => {
    if (!token) {
      setMyPredictions([]);
      return;
    }
    let cancelled = false;
    api
      .getMyPredictions(match.id, token)
      .then((res) => {
        if (!cancelled) setMyPredictions(res.predictions);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [match.id, match.game_id, match.innings, match.seq, token]);

  const activePick = myPredictions.find(
    (p) => p.innings === match.innings && p.over === targetOver,
  );
  const myStanding = user ? standings.find((s) => s.user_id === user.id) : null;

  async function handlePick(bucket: Bucket) {
    if (!token) {
      onOpenAuth();
      return;
    }
    setPendingBucket(bucket);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await api.submitPrediction(
        match.id,
        match.innings,
        targetOver,
        bucket,
        token,
      );
      setMyPredictions((prev) => [...prev, res.prediction]);
      setFeedback(`Locked ${bucket} for Over ${targetOver}`);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Prediction failed');
    } finally {
      setPendingBucket(null);
    }
  }

  return (
    <section className="panel-card prediction-card" aria-label="Next Over Prediction">
      <div className="panel-header">
        <h2 className="panel-eyebrow">NEXT OVER PREDICTION</h2>
        <button
          type="button"
          className="btn-ghost-sm"
          onClick={() => setShowLeaderboard((v) => !v)}
          aria-expanded={showLeaderboard}
        >
          {showLeaderboard ? 'Hide Standings' : `Standings (${standings.length})`}
        </button>
      </div>

      <p className="prediction-subline">
        RUNS IN OVER {targetOver} (CURRENT: {match.runs}/{match.wickets})
        {' · '}
        <span className={isTargetLocked ? 'state-locked-text' : 'state-open-text'}>
          {isTargetLocked ? 'LOCKED' : 'OPEN'}
        </span>
      </p>

      <div className="prediction-buckets">
        {BUCKET_OPTIONS.map((opt) => {
          const isSelected = activePick?.bucket === opt.value;
          const isPending = pendingBucket === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              className={`bucket-btn ${isSelected ? 'is-selected' : ''} ${isPending ? 'is-pending' : ''}`}
              disabled={pendingBucket !== null || isTargetLocked || Boolean(activePick)}
              onClick={() => void handlePick(opt.value)}
            >
              {isPending ? '...' : opt.label}
            </button>
          );
        })}
      </div>

      {activePick ? (
        <p className="prediction-status-line">
          Your pick: <strong>{activePick.bucket}</strong>
          {activePick.is_scored
            ? ` · Actual ${activePick.actual_runs} runs (+${activePick.points} pts)`
            : ' · Awaiting over end'}
        </p>
      ) : feedback ? (
        <p className="prediction-status-line" role="status">
          {feedback}
        </p>
      ) : myStanding ? (
        <p className="prediction-status-line">
          Rank #{myStanding.rank} · {myStanding.points} pts
        </p>
      ) : null}

      {errorMsg ? (
        <div className="error-banner" role="alert" style={{ marginTop: '0.55rem' }}>
          {errorMsg}
        </div>
      ) : null}

      {showLeaderboard ? (
        <div className="standings-box">
          <h3 className="panel-eyebrow" style={{ marginBottom: '0.45rem' }}>
            LEADERBOARD
          </h3>
          {standings.length === 0 ? (
            <p className="muted-text" style={{ margin: 0 }}>
              No scored predictions yet.
            </p>
          ) : (
            <div className="standings-list">
              {standings.slice(0, 8).map((s) => (
                <div
                  key={s.user_id}
                  className={`standings-row ${user?.id === s.user_id ? 'is-me' : ''}`}
                >
                  <span>
                    #{s.rank} {s.name}
                  </span>
                  <strong>{s.points} pts</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
