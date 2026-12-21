import type {
  AdminKpis,
  AdminLoginEvent,
  AdminUserDetailResponse,
  AdminUserRow,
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
  logout(token: string) {
    return request<{ status: string }>(
      '/api/auth/logout',
      { method: 'POST' },
      token,
    );
  },
  getAdminUsers(
    params: {
      search?: string;
      role?: string;
      date_from?: string;
      date_to?: string;
      page?: number;
      page_size?: number;
    },
    token: string,
  ) {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.role && params.role !== 'all') qs.set('role', params.role);
    if (params.date_from) qs.set('date_from', params.date_from);
    if (params.date_to) qs.set('date_to', params.date_to);
    if (params.page) qs.set('page', String(params.page));
    if (params.page_size) qs.set('page_size', String(params.page_size));
    return request<{
      kpis: AdminKpis;
      users: AdminUserRow[];
      pagination: { page: number; page_size: number; total: number };
    }>(`/api/admin/users?${qs.toString()}`, {}, token);
  },
  getAdminUserDetail(userId: number, token: string) {
    return request<AdminUserDetailResponse>(
      `/api/admin/users/${userId}`,
      {},
      token,
    );
  },
  getAdminActivity(token: string) {
    return request<{ events: AdminLoginEvent[] }>(
      '/api/admin/activity?limit=50',
      {},
      token,
    );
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
