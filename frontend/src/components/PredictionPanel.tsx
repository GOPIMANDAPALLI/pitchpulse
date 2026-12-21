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

const BUCKETS: Array<{ value: Bucket; label: string }> = [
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
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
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
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.submitPrediction(
        match.id,
        match.innings,
        targetOver,
        bucket,
        token,
      );
      setMyPredictions((prev) => [...prev, res.prediction]);
      setFeedback(`Locked in ${bucket} runs for Over ${targetOver}.`);
    } catch (err) {
      if (err instanceof ApiError) {
        setFeedback(err.message);
      } else {
        setFeedback('Could not submit prediction.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="card" aria-label="Prediction Arena">
      <div className="card-title-row">
        <div>
          <h2 className="card-title">Predict Over {targetOver}</h2>
          <span className="muted-text">
            Innings {match.innings} · {isTargetLocked ? 'Locked' : 'Open for picks'}
          </span>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setShowLeaderboard((v) => !v)}
          aria-expanded={showLeaderboard}
        >
          {showLeaderboard ? 'Hide Leaderboard' : `Leaderboard (${standings.length})`}
        </button>
      </div>

      {myStanding ? (
        <div className="muted-text" style={{ marginBottom: '0.6rem' }}>
          Your rank: <strong>#{myStanding.rank}</strong> · <strong>{myStanding.points} pts</strong>
        </div>
      ) : null}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
        {BUCKETS.map((b) => {
          const isSelected = activePick?.bucket === b.value;
          return (
            <button
              key={b.value}
              type="button"
              className={`btn ${isSelected ? 'btn-primary' : ''}`}
              disabled={submitting || isTargetLocked || Boolean(activePick)}
              onClick={() => void handlePick(b.value)}
            >
              {b.label}
            </button>
          );
        })}
      </div>

      {activePick ? (
        <p className="muted-text" style={{ marginTop: '0.6rem', marginBottom: 0 }}>
          Your pick for Over {targetOver}: <strong>{activePick.bucket}</strong>
          {activePick.is_scored
            ? ` · Result: ${activePick.actual_runs} runs (+${activePick.points} pts)`
            : ' · Waiting for over completion'}
        </p>
      ) : null}

      {feedback ? (
        <p className="muted-text" role="status" style={{ marginTop: '0.5rem', marginBottom: 0 }}>
          {feedback}
        </p>
      ) : null}

      {myPredictions.some((p) => p.is_scored) ? (
        <div style={{ marginTop: '0.75rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.6rem' }}>
          <div className="muted-text" style={{ fontWeight: 600, marginBottom: '0.35rem' }}>
            Recent Scored Picks
          </div>
          {myPredictions
            .filter((p) => p.is_scored)
            .slice(-3)
            .reverse()
            .map((p) => (
              <div key={p.id} className="muted-text" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>
                  Inn {p.innings} Ov {p.over}: {p.bucket} (actual {p.actual_runs})
                </span>
                <strong>+{p.points} pts</strong>
              </div>
            ))}
        </div>
      ) : null}

      {showLeaderboard ? (
        <div
          style={{
            marginTop: '0.85rem',
            borderTop: '1px solid var(--border-subtle)',
            paddingTop: '0.75rem',
          }}
        >
          <h3 className="card-title" style={{ marginBottom: '0.5rem', fontSize: '0.88rem' }}>
            Arena Standings
          </h3>
          {standings.length === 0 ? (
            <p className="muted-text" style={{ margin: 0 }}>
              No scored predictions yet. Pick an over to get on the board!
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              {standings.slice(0, 10).map((s) => (
                <div
                  key={s.user_id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.84rem',
                    padding: '0.3rem 0.5rem',
                    borderRadius: '7px',
                    background:
                      user?.id === s.user_id ? 'rgba(56, 189, 248, 0.14)' : 'transparent',
                  }}
                >
                  <span>
                    #{s.rank} {s.name}
                  </span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{s.points} pts</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
