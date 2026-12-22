import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type {
  BallEvent,
  ChatMsg,
  InningsHighlightsGroup,
  LeaderboardEntry,
  MatchSnapshot,
} from '../types';

export type ConnectionState = 'connecting' | 'live' | 'reconnecting' | 'offline';
export type ReactionKind = 'none' | 'four' | 'six' | 'wicket';

export interface BallAlert {
  seq: number;
  kind: 'six' | 'four' | 'run';
  label: string;
}

const OFFLINE_CACHE_KEY = 'pitchpulse_offline_snapshot_v1';

interface OfflineSnapshot {
  match: MatchSnapshot;
  balls: BallEvent[];
  savedAt: string;
  lastSeq: number;
}

export function useMatchSocket(matchId: string) {
  const [match, setMatch] = useState<MatchSnapshot | null>(null);
  const [balls, setBalls] = useState<BallEvent[]>([]);
  const [standings, setStandings] = useState<LeaderboardEntry[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [highlights, setHighlights] = useState<InningsHighlightsGroup[]>([]);
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [reaction, setReaction] = useState<ReactionKind>('none');
  const [ballAlert, setBallAlert] = useState<BallAlert | null>(null);
  const [animateSeq, setAnimateSeq] = useState<number | null>(null);
  const [caughtUpNotice, setCaughtUpNotice] = useState<string | null>(null);
  const [offlineSavedAt, setOfflineSavedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const lastSeqRef = useRef<number>(0);
  const isCatchingUpRef = useRef<boolean>(false);
  const bufferedEventsRef = useRef<BallEvent[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const reactionTimerRef = useRef<number | null>(null);
  const alertTimerRef = useRef<number | null>(null);
  const lastAlertSeqRef = useRef<number>(0);
  const attemptRef = useRef<number>(0);
  const hasConnectedOnceRef = useRef<boolean>(false);

  const triggerReaction = useCallback((ball: BallEvent) => {
    if (ball.seq <= lastAlertSeqRef.current) return;
    lastAlertSeqRef.current = ball.seq;
    setAnimateSeq(ball.seq);

    if (reactionTimerRef.current) {
      window.clearTimeout(reactionTimerRef.current);
      reactionTimerRef.current = null;
    }
    if (alertTimerRef.current) {
      window.clearTimeout(alertTimerRef.current);
      alertTimerRef.current = null;
    }

    if (ball.is_wicket) {
      setBallAlert(null);
      setReaction('wicket');
      reactionTimerRef.current = window.setTimeout(() => setReaction('none'), 650);
      return;
    }

    setReaction('none');
    let nextAlert: BallAlert | null = null;
    if (ball.batter_runs === 6) {
      nextAlert = { seq: ball.seq, kind: 'six', label: '+6 · SIX!' };
    } else if (ball.batter_runs === 4) {
      nextAlert = { seq: ball.seq, kind: 'four', label: '+4 · FOUR!' };
    } else if (ball.batter_runs === 3 && ball.extras === 0) {
      nextAlert = { seq: ball.seq, kind: 'run', label: '+3 RUNS' };
    } else if (ball.batter_runs === 2 && ball.extras === 0) {
      nextAlert = { seq: ball.seq, kind: 'run', label: '+2 RUNS' };
    } else if (ball.batter_runs === 1 && ball.extras === 0) {
      nextAlert = { seq: ball.seq, kind: 'run', label: '+1 RUN' };
    }

    setBallAlert(nextAlert);
    if (nextAlert) {
      alertTimerRef.current = window.setTimeout(() => setBallAlert(null), 850);
    }
  }, []);

  const persistOfflineSnapshot = useCallback(
    (nextMatch: MatchSnapshot | null, nextBalls: BallEvent[]) => {
      if (!nextMatch) return;
      const savedAt = new Date().toISOString();
      const payload: OfflineSnapshot = {
        match: nextMatch,
        balls: nextBalls.slice(-60),
        savedAt,
        lastSeq: lastSeqRef.current,
      };
      try {
        localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(payload));
        setOfflineSavedAt(savedAt);
      } catch {
        // Ignore storage quota errors
      }
    },
    [],
  );

  const applyBallList = useCallback(
    (incoming: BallEvent[], animateLatest: boolean) => {
      if (incoming.length === 0) return 0;
      let addedCount = 0;

      setBalls((prev) => {
        const seen = new Set(prev.map((b) => b.seq));
        const next = [...prev];
        for (const b of incoming) {
          if (!seen.has(b.seq)) {
            seen.add(b.seq);
            next.push(b);
            addedCount += 1;
          }
        }
        next.sort((a, b) => a.seq - b.seq);
        if (next.length > 0) {
          lastSeqRef.current = Math.max(lastSeqRef.current, next[next.length - 1].seq);
        }
        return next.slice(-180);
      });

      const lastBall = incoming[incoming.length - 1];
      if (lastBall.match) {
        setMatch(lastBall.match);
      } else {
        setMatch((prev) =>
          prev
            ? {
                ...prev,
                runs: lastBall.score.runs,
                wickets: lastBall.score.wickets,
                legal_balls: lastBall.score.legal_balls,
                overs: lastBall.score.overs,
                run_rate: lastBall.score.run_rate,
                seq: Math.max(prev.seq, lastBall.seq),
              }
            : prev,
        );
      }

      if (animateLatest && lastBall) {
        triggerReaction(lastBall);
      }
      return addedCount;
    },
    [triggerReaction],
  );

  // Initial load (with offline fallback)
  useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      setLoading(true);
      try {
        const [detail, ballsRes, lbRes, chatRes] = await Promise.all([
          api.getMatchDetail(matchId),
          api.getBallsSince(matchId, 0),
          api.getLeaderboard(matchId),
          api.getChat(matchId),
        ]);
        if (cancelled) return;
        setMatch(detail.match);
        setHighlights(detail.highlights);
        setStandings(lbRes.standings);
        setChatMessages(chatRes.messages);
        const sorted = [...ballsRes.balls].sort((a, b) => a.seq - b.seq);
        setBalls(sorted);
        const maxSeq = sorted.length > 0 ? sorted[sorted.length - 1].seq : detail.match.seq;
        lastSeqRef.current = maxSeq;
        persistOfflineSnapshot(detail.match, sorted);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        try {
          const raw = localStorage.getItem(OFFLINE_CACHE_KEY);
          if (raw) {
            const cached = JSON.parse(raw) as OfflineSnapshot;
            setMatch(cached.match);
            setBalls(cached.balls);
            lastSeqRef.current = cached.lastSeq || cached.match.seq;
            setOfflineSavedAt(cached.savedAt);
            setConnectionState('offline');
            setError(null);
          } else {
            setError(err instanceof Error ? err.message : 'Unable to load match');
          }
        } catch {
          setError(err instanceof Error ? err.message : 'Unable to load match');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadInitial();
    return () => {
      cancelled = true;
    };
  }, [matchId, persistOfflineSnapshot]);

  // Save offline snapshot whenever match updates while online
  useEffect(() => {
    if (match && connectionState === 'live') {
      persistOfflineSnapshot(match, balls);
    }
  }, [match, balls, connectionState, persistOfflineSnapshot]);

  // WebSocket + ordered reconnect replay
  useEffect(() => {
    let disposed = false;

    async function reconcileMissedBalls() {
      isCatchingUpRef.current = true;
      bufferedEventsRef.current = [];
      try {
        const missedRes = await api.getBallsSince(matchId, lastSeqRef.current);
        if (disposed) return;
        const missed = [...missedRes.balls].sort((a, b) => a.seq - b.seq);
        const buffered = [...bufferedEventsRef.current].sort((a, b) => a.seq - b.seq);
        const combined = [...missed, ...buffered];

        // Skip stacked highlight animations during catch-up
        const added = applyBallList(combined, false);
        if (added > 0) {
          setCaughtUpNotice(`Caught up · ${added} ${added === 1 ? 'ball' : 'balls'}`);
          window.setTimeout(() => setCaughtUpNotice(null), 4000);
        }
        const detail = await api.getMatchDetail(matchId);
        if (!disposed) {
          setMatch(detail.match);
          setHighlights(detail.highlights);
        }
      } catch {
        // Ignore transient catch-up error; live stream continues
      } finally {
        isCatchingUpRef.current = false;
        bufferedEventsRef.current = [];
      }
    }

    function connect() {
      if (disposed) return;
      if (!navigator.onLine) {
        setConnectionState('offline');
        return;
      }

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const sinceParam = lastSeqRef.current;
      const wsUrl = `${proto}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${sinceParam}`;

      setConnectionState(hasConnectedOnceRef.current ? 'reconnecting' : 'connecting');
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) return;
        const isReconnect = hasConnectedOnceRef.current;
        hasConnectedOnceRef.current = true;
        attemptRef.current = 0;
        setConnectionState('live');
        if (isReconnect) {
          void reconcileMissedBalls();
        }
      };

      ws.onmessage = (event) => {
        if (disposed) return;
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ball') {
            const ball = msg as BallEvent;
            if (isCatchingUpRef.current) {
              bufferedEventsRef.current.push(ball);
              return;
            }
            applyBallList([ball], true);
          } else if (msg.type === 'commentary') {
            setBalls((prev) =>
              prev.map((b) => (b.seq === msg.seq ? { ...b, commentary: msg.commentary } : b)),
            );
          } else if (msg.type === 'leaderboard') {
            setStandings(msg.standings || []);
          } else if (msg.type === 'chat' && msg.message) {
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === msg.message.id)) return prev;
              return [...prev, msg.message].slice(-60);
            });
          } else if (msg.type === 'highlights') {
            setHighlights((prev) => {
              const filtered = prev.filter(
                (h) => !(h.game_id === msg.game_id && h.innings === msg.innings),
              );
              return [...filtered, { game_id: msg.game_id, innings: msg.innings, highlights: msg.highlights }];
            });
          }
        } catch {
          // Ignore malformed WS payloads
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        if (!navigator.onLine) {
          setConnectionState('offline');
          return;
        }
        setConnectionState('reconnecting');
        const delay = Math.min(8000, 600 * Math.pow(1.6, attemptRef.current));
        attemptRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    const handleOnline = () => {
      if (!disposed) {
        if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
        connect();
      }
    };
    const handleOffline = () => {
      if (!disposed) setConnectionState('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    connect();

    return () => {
      disposed = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
      if (alertTimerRef.current) window.clearTimeout(alertTimerRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [matchId, applyBallList]);

  return {
    match,
    balls,
    standings,
    chatMessages,
    highlights,
    connectionState,
    reaction,
    ballAlert,
    animateSeq,
    caughtUpNotice,
    offlineSavedAt,
    loading,
    error,
    setStandings,
  };
}
