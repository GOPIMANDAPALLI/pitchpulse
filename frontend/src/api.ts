import type {
  AskResponse,
  BallEvent,
  Bucket,
  ChatMsg,
  InningsHighlightsGroup,
  LeaderboardEntry,
  MatchSnapshot,
  PredictionRecord,
  ScorecardData,
  User,
} from './types';

const API_BASE = '';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, data.detail || res.statusText || 'Request failed');
  }
  return data as T;
}

export const api = {
  signup(email: string, password: string, name: string) {
    return request<{ token: string; user: User }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, name }),
    });
  },
  login(email: string, password: string) {
    return request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },
  getMatches() {
    return request<{ matches: MatchSnapshot[] }>('/api/matches');
  },
  getMatchDetail(matchId: string) {
    return request<{ match: MatchSnapshot; highlights: InningsHighlightsGroup[] }>(
      `/api/matches/${encodeURIComponent(matchId)}`,
    );
  },
  getScorecard(matchId: string) {
    return request<{ match: MatchSnapshot; scorecard: ScorecardData }>(
      `/api/matches/${encodeURIComponent(matchId)}/scorecard`,
    );
  },
  getBallsSince(matchId: string, since: number) {
    return request<{ balls: BallEvent[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}`,
    );
  },
  getLeaderboard(matchId: string) {
    return request<{ standings: LeaderboardEntry[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/leaderboard`,
    );
  },
  getMyPredictions(matchId: string, token: string) {
    return request<{ predictions: PredictionRecord[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions/me`,
      {},
      token,
    );
  },
  submitPrediction(
    matchId: string,
    innings: number,
    over: number,
    bucket: Bucket,
    token: string,
  ) {
    return request<{ prediction: PredictionRecord }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions`,
      {
        method: 'POST',
        body: JSON.stringify({ innings, over, bucket }),
      },
      token,
    );
  },
  getChat(matchId: string) {
    return request<{ messages: ChatMsg[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat`,
    );
  },
  postChat(matchId: string, text: string, token: string) {
    return request<{ message: ChatMsg }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat`,
      {
        method: 'POST',
        body: JSON.stringify({ text }),
      },
      token,
    );
  },
  askMatch(matchId: string, question: string) {
    return request<AskResponse>(
      `/api/matches/${encodeURIComponent(matchId)}/ask`,
      {
        method: 'POST',
        body: JSON.stringify({ question }),
      },
    );
  },
  adminSimulate(matchId: string, token: string) {
    return request<{ ball: BallEvent }>(
      `/api/matches/${encodeURIComponent(matchId)}/simulate`,
      { method: 'POST' },
      token,
    );
  },
};
