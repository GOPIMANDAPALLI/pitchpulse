export type Bucket = '0-5' | '6-10' | '11+';

export interface User {
  id: number;
  email: string;
  name: string;
  role: 'fan' | 'admin';
}

export interface MatchSnapshot {
  id: string;
  title: string;
  venue: string;
  status: string;
  game_id: string;
  game_number: number;
  team_a: string;
  team_a_short: string;
  team_b: string;
  team_b_short: string;
  innings: number;
  batting_team: string;
  bowling_team: string;
  runs: number;
  wickets: number;
  legal_balls: number;
  overs: string;
  run_rate: number;
  target: number | null;
  overs_per_innings: number;
  seq: number;
  result_text: string | null;
  updated_at: string;
}

export interface BallTrajectory {
  angle_deg: number;
  distance_m: number;
  zone: string;
}

export interface BallEvent {
  type: 'ball';
  id: number;
  match_id: string;
  game_id: string;
  seq: number;
  innings: number;
  over: number;
  ball_in_over: number;
  batting_team: string;
  batter: string;
  non_striker: string;
  bowler: string;
  batter_runs: number;
  extras: number;
  total_runs: number;
  extra_type: 'none' | 'wide' | 'noball' | 'bye' | 'legbye';
  is_wicket: boolean;
  wicket_type: string | null;
  dismissed_batter: string | null;
  is_legal: boolean;
  score: {
    runs: number;
    wickets: number;
    legal_balls: number;
    overs: string;
    run_rate: number;
  };
  factual_label: string;
  commentary: string | null;
  trajectory: BallTrajectory | null;
  created_at: string;
  match?: MatchSnapshot;
}

export interface PredictionRecord {
  id: number;
  game_id: string;
  innings: number;
  over: number;
  bucket: Bucket;
  is_scored: boolean;
  points: number | null;
  actual_runs: number | null;
}

export interface LeaderboardEntry {
  rank: number;
  user_id: number;
  name: string;
  points: number;
  predictions_count: number;
}

export interface ChatMsg {
  id: number;
  match_id: string;
  user_id: number;
  user_name: string;
  text: string;
  created_at: string;
}

export interface InningsHighlightItem {
  title: string;
  detail: string;
  over: number | null;
  seq: number | null;
}

export interface InningsHighlightsGroup {
  innings: number;
  game_id: string;
  highlights: InningsHighlightItem[];
}

export interface AskResponse {
  answer: string;
  intent: string;
  evidence: {
    seq?: number;
    over?: number;
    type?: string;
  } | null;
}

export interface BatterStat {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strike_rate: number;
  dismissal: string;
  is_out: boolean;
}

export interface BowlerStat {
  name: string;
  legal_balls: number;
  overs: string;
  runs: number;
  wickets: number;
  economy: number;
}

export interface InningsScorecard {
  innings: number;
  batting_team: string;
  runs: number;
  wickets: number;
  overs: string;
  run_rate: number;
  batters: BatterStat[];
  bowlers: BowlerStat[];
}

export interface ScorecardData {
  innings_1: InningsScorecard;
  innings_2: InningsScorecard;
}

export interface AdminKpis {
  total_users: number;
  new_signups_today: number;
  successful_logins_today: number;
  active_sessions: number;
}

export interface AdminUserRow {
  id: number;
  name: string;
  email: string;
  role: 'fan' | 'admin';
  joined_ist: string | null;
  last_login_ist: string | null;
  session_status: 'Active' | 'Signed out';
}

export interface AdminLoginEvent {
  id: number;
  user_id?: number | null;
  email?: string;
  event_type: 'signup' | 'login_success' | 'login_failed' | 'logout';
  timestamp_ist: string | null;
}

export interface AdminUserDetailResponse {
  user: {
    id: number;
    name: string;
    email: string;
    role: 'fan' | 'admin';
    joined_ist: string | null;
    account_status: string;
    session_status: 'Active' | 'Signed out';
  };
  login_history: AdminLoginEvent[];
}
