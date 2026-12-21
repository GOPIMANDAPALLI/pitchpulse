import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import { useMatchSocket } from '../hooks/useMatchSocket';
import type {
  AdminKpis,
  AdminLoginEvent,
  AdminUserDetailResponse,
  AdminUserRow,
  User,
} from '../types';
import { getBallMarkerLabel } from './BallPill';

type AdminTab = 'overview' | 'users' | 'activity' | 'simulator';

interface AdminDashboardPageProps {
  user: User | null;
  token: string | null;
  onNavigate: (path: string) => void;
  onLogout: () => void;
}

const EVENT_LABELS: Record<string, { label: string; tone: string }> = {
  login_success: { label: 'Successful login', tone: 'is-success' },
  logout: { label: 'Signed out', tone: 'is-neutral' },
  login_failed: { label: 'Failed login', tone: 'is-danger' },
  signup: { label: 'Account created', tone: 'is-lime' },
};

export function AdminDashboardPage({
  user,
  token,
  onNavigate,
  onLogout,
}: AdminDashboardPageProps) {
  const [tab, setTab] = useState<AdminTab>('users'); // Default: Users & Login Activity
  const { match, balls } = useMatchSocket('demo');

  const [kpis, setKpis] = useState<AdminKpis>({
    total_users: 0,
    new_signups_today: 0,
    successful_logins_today: 0,
    active_sessions: 0,
  });
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [totalUsersCount, setTotalUsersCount] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loadingUsers, setLoadingUsers] = useState(false);

  const [selectedDetail, setSelectedDetail] = useState<AdminUserDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [activityEvents, setActivityEvents] = useState<AdminLoginEvent[]>([]);

  const [simulating, setSimulating] = useState(false);
  const [simFeedback, setSimFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    if (!token || user?.role !== 'admin') return;
    setLoadingUsers(true);
    setAdminError(null);
    try {
      const res = await api.getAdminUsers(
        {
          search: search.trim() || undefined,
          role: roleFilter,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          page,
          page_size: pageSize,
        },
        token,
      );
      setKpis(res.kpis);
      setUsers(res.users);
      setTotalUsersCount(res.pagination.total);
    } catch (err) {
      setAdminError(err instanceof ApiError ? err.message : 'Unable to load users.');
    } finally {
      setLoadingUsers(false);
    }
  }, [token, user?.role, search, roleFilter, dateFrom, dateTo, page]);

  const loadActivity = useCallback(async () => {
    if (!token || user?.role !== 'admin') return;
    try {
      const res = await api.getAdminActivity(token);
      setActivityEvents(res.events);
    } catch {
      // Ignore transient error
    }
  }, [token, user?.role]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (tab === 'activity' || tab === 'overview') {
      void loadActivity();
    }
  }, [tab, loadActivity]);

  if (!user || !token) {
    return (
      <div className="pp-welcome-page">
        <div className="pp-stadium-bg" aria-hidden="true" />
        <div className="pp-welcome-scrim" aria-hidden="true" />
        <main className="pp-welcome-wrap">
          <div className="pp-welcome-card">
            <h1 className="pp-card-title">Admin Sign-In Required</h1>
            <p className="muted-text">Please sign in with an administrator account to access this dashboard.</p>
            <button type="button" className="pp-lime-cta" onClick={() => onNavigate('/admin/login')}>
              Go to Admin Login
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (user.role !== 'admin') {
    return (
      <div className="pp-welcome-page">
        <div className="pp-stadium-bg" aria-hidden="true" />
        <div className="pp-welcome-scrim" aria-hidden="true" />
        <main className="pp-welcome-wrap">
          <div className="pp-welcome-card">
            <h1 className="pp-card-title" style={{ color: '#fca5a5' }}>Access Denied (403)</h1>
            <p className="muted-text">
              Signed in as <strong>{user.email}</strong> (role: <code>{user.role}</code>). Administrator privileges are required to access <code>/admin</code>.
            </p>
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <button type="button" className="pp-lime-cta" onClick={() => onNavigate('/match/demo')}>
                Back to Match Centre
              </button>
              <button type="button" className="pp-btn-outline" onClick={onLogout}>
                Sign out
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  async function handleSelectUser(userId: number) {
    if (!token) return;
    setLoadingDetail(true);
    try {
      const detail = await api.getAdminUserDetail(userId, token);
      setSelectedDetail(detail);
    } catch (err) {
      setAdminError(err instanceof ApiError ? err.message : 'Unable to load user details.');
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleSimulateNextBall() {
    if (!token || !match) return;
    setSimulating(true);
    setSimFeedback(null);
    try {
      const res = await api.adminSimulate(match.id, token);
      const b = res.ball;
      setSimFeedback({
        kind: 'ok',
        text: `Seq #${b.seq}: ${b.bowler} to ${b.batter} (${b.factual_label}) — ${b.score.runs}/${b.score.wickets} (${b.score.overs} ov)`,
      });
    } catch (err) {
      setSimFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to simulate delivery.',
      });
    } finally {
      setSimulating(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalUsersCount / pageSize));
  const recentBalls = [...balls].reverse().slice(0, 12);

  const maxBalls = match ? match.overs_per_innings * 6 : 30;
  const ballsRemaining = match ? Math.max(0, maxBalls - match.legal_balls) : 0;
  const runsNeeded =
    match && match.innings === 2 && match.target !== null
      ? Math.max(0, match.target - match.runs)
      : null;

  return (
    <div className="pp-admin-shell">
      {/* 224px Desktop Sidebar */}
      <aside className="pp-admin-sidebar" aria-label="Admin Navigation">
        <div className="pp-admin-brand">
          <div className="pp-wordmark-sm">
            <span className="pp-word-white">PITCH</span>
            <span className="pp-word-lime">PULSE</span>
          </div>
          <span className="pp-admin-sub">Admin</span>
        </div>

        <nav className="pp-admin-nav">
          <button
            type="button"
            className={`pp-side-btn ${tab === 'overview' ? 'is-active' : ''}`}
            onClick={() => setTab('overview')}
          >
            Overview
          </button>
          <button
            type="button"
            className={`pp-side-btn ${tab === 'users' ? 'is-active' : ''}`}
            onClick={() => setTab('users')}
          >
            Users
          </button>
          <button
            type="button"
            className={`pp-side-btn ${tab === 'activity' ? 'is-active' : ''}`}
            onClick={() => setTab('activity')}
          >
            Login Activity
          </button>
          <button
            type="button"
            className={`pp-side-btn ${tab === 'simulator' ? 'is-active' : ''}`}
            onClick={() => setTab('simulator')}
          >
            Match Simulator
          </button>
        </nav>

        <div className="pp-admin-side-footer">
          <button
            type="button"
            className="pp-side-btn"
            onClick={() => onNavigate('/match/demo')}
          >
            Live Match Centre
          </button>
          <button type="button" className="pp-side-btn" onClick={onLogout}>
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="pp-admin-main">
        <header className="pp-admin-topbar">
          <h1 className="pp-admin-heading">
            {tab === 'simulator'
              ? 'Match Simulator Dashboard'
              : tab === 'activity'
                ? 'Login Activity'
                : tab === 'overview'
                  ? 'Overview'
                  : 'Users & Login Activity'}
          </h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span className="pp-status-chip">
              <span className="pp-dot-lime" aria-hidden="true" />
              {tab === 'simulator' ? 'Simulator running' : 'Live backend'}
            </span>
          </div>
        </header>

        {adminError ? (
          <div className="pp-error-box" role="alert" style={{ marginBottom: '1rem' }}>
            {adminError}
          </div>
        ) : null}

        {/* KPIs (shown on Overview & Users) */}
        {tab === 'users' || tab === 'overview' ? (
          <div className="pp-kpi-grid">
            <div className="pp-kpi-card">
              <span className="pp-kpi-label">Total users</span>
              <strong className="pp-kpi-value">{kpis.total_users}</strong>
            </div>
            <div className="pp-kpi-card">
              <span className="pp-kpi-label">New signups today</span>
              <strong className="pp-kpi-value">{kpis.new_signups_today}</strong>
            </div>
            <div className="pp-kpi-card">
              <span className="pp-kpi-label">Successful logins today</span>
              <strong className="pp-kpi-value">{kpis.successful_logins_today}</strong>
            </div>
            <div className="pp-kpi-card">
              <span className="pp-kpi-label">Active sessions</span>
              <strong className="pp-kpi-value">{kpis.active_sessions}</strong>
            </div>
          </div>
        ) : null}

        {/* Users & Detail Split (70:30 when open) */}
        {tab === 'users' ? (
          <div className={`pp-users-split ${selectedDetail ? 'has-detail' : ''}`}>
            <section className="pp-admin-panel" aria-label="Users Table">
              <div className="pp-filter-bar">
                <input
                  type="search"
                  className="pp-filter-input"
                  placeholder="Search by name or email"
                  aria-label="Search by name or email"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
                <select
                  className="pp-filter-select"
                  aria-label="Filter by role"
                  value={roleFilter}
                  onChange={(e) => {
                    setRoleFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="all">Role: All Roles</option>
                  <option value="admin">Role: Admin</option>
                  <option value="fan">Role: Fan</option>
                </select>
                <input
                  type="date"
                  className="pp-filter-select"
                  aria-label="Joined from date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setPage(1);
                  }}
                />
                <input
                  type="date"
                  className="pp-filter-select"
                  aria-label="Joined to date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <div className="table-scroll">
                <table className="pp-admin-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Joined</th>
                      <th>Last login</th>
                      <th>Session</th>
                      <th>View</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingUsers ? (
                      <tr>
                        <td colSpan={7} className="muted-text">Loading users...</td>
                      </tr>
                    ) : users.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="muted-text">No matching users found.</td>
                      </tr>
                    ) : (
                      users.map((u) => {
                        const isSelected = selectedDetail?.user.id === u.id;
                        return (
                          <tr key={u.id} className={isSelected ? 'is-selected-row' : ''}>
                            <td><strong>{u.name}</strong></td>
                            <td className="muted-text">{u.email}</td>
                            <td>
                              <span className={`pp-role-pill ${u.role === 'admin' ? 'is-admin' : ''}`}>
                                {u.role === 'admin' ? 'Admin' : 'Fan'}
                              </span>
                            </td>
                            <td className="muted-text">{u.joined_ist || '—'}</td>
                            <td className="muted-text">{u.last_login_ist || 'Never'}</td>
                            <td>
                              <span className={`pp-sess-pill ${u.session_status === 'Active' ? 'is-active' : ''}`}>
                                ● {u.session_status}
                              </span>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="pp-view-btn"
                                onClick={() => void handleSelectUser(u.id)}
                              >
                                View
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="pp-pagination-row">
                <span className="muted-text">
                  Page {page} of {totalPages} ({totalUsersCount} total)
                </span>
                <div style={{ display: 'flex', gap: '0.45rem' }}>
                  <button
                    type="button"
                    className="pp-btn-outline-sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    className="pp-btn-outline-sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                  </button>
                </div>
              </div>
            </section>

            {selectedDetail ? (
              <aside className="pp-user-detail-panel" aria-label="User Detail">
                <div className="pp-detail-header">
                  <h2 style={{ margin: 0, fontSize: '1.1rem' }}>{selectedDetail.user.name}</h2>
                  <button
                    type="button"
                    className="pp-close-x"
                    aria-label="Close user detail"
                    onClick={() => setSelectedDetail(null)}
                  >
                    ✕
                  </button>
                </div>

                {loadingDetail ? (
                  <p className="muted-text">Loading...</p>
                ) : (
                  <>
                    <div className="pp-detail-box">
                      <div className="pp-detail-sub">Account details</div>
                      <div className="pp-detail-kv">
                        <span className="muted-text">Email</span>
                        <strong>{selectedDetail.user.email}</strong>
                      </div>
                      <div className="pp-detail-kv">
                        <span className="muted-text">Joined</span>
                        <span>{selectedDetail.user.joined_ist}</span>
                      </div>
                      <div className="pp-detail-kv">
                        <span className="muted-text">Role</span>
                        <span className={`pp-role-pill ${selectedDetail.user.role === 'admin' ? 'is-admin' : ''}`}>
                          {selectedDetail.user.role === 'admin' ? 'Admin' : 'Fan'}
                        </span>
                      </div>
                      <div className="pp-detail-kv">
                        <span className="muted-text">Session</span>
                        <span className={`pp-sess-pill ${selectedDetail.user.session_status === 'Active' ? 'is-active' : ''}`}>
                          ● {selectedDetail.user.session_status}
                        </span>
                      </div>
                    </div>

                    <div className="pp-detail-box">
                      <div className="pp-detail-sub">Login history</div>
                      {selectedDetail.login_history.length === 0 ? (
                        <p className="muted-text" style={{ margin: 0 }}>
                          No recorded login events for this account.
                        </p>
                      ) : (
                        <div className="pp-history-list">
                          {selectedDetail.login_history.map((ev) => {
                            const meta = EVENT_LABELS[ev.event_type] || {
                              label: ev.event_type,
                              tone: 'is-neutral',
                            };
                            return (
                              <div key={ev.id} className="pp-history-row">
                                <span className={`pp-ev-badge ${meta.tone}`}>{meta.label}</span>
                                <span className="muted-text" style={{ fontSize: '0.75rem' }}>
                                  {ev.timestamp_ist}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </aside>
            ) : null}
          </div>
        ) : null}

        {/* Login Activity Tab & Overview Activity */}
        {tab === 'activity' || tab === 'overview' ? (
          <section className="pp-admin-panel" aria-label="Recent Login Activity">
            <div className="panel-header">
              <h2 className="panel-eyebrow">RECENT AUTHENTICATION EVENTS (IST)</h2>
              <button type="button" className="pp-btn-outline-sm" onClick={() => void loadActivity()}>
                Refresh
              </button>
            </div>
            {activityEvents.length === 0 ? (
              <p className="muted-text" style={{ margin: 0 }}>No authentication events recorded yet.</p>
            ) : (
              <div className="table-scroll">
                <table className="pp-admin-table">
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Email</th>
                      <th>Timestamp (IST)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activityEvents.map((ev) => {
                      const meta = EVENT_LABELS[ev.event_type] || {
                        label: ev.event_type,
                        tone: 'is-neutral',
                      };
                      return (
                        <tr key={ev.id}>
                          <td>
                            <span className={`pp-ev-badge ${meta.tone}`}>{meta.label}</span>
                          </td>
                          <td>{ev.email}</td>
                          <td className="muted-text">{ev.timestamp_ist}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : null}

        {/* Match Simulator Tab (PitchPulse-Admin.png) */}
        {tab === 'simulator' ? (
          <div className="stack-col">
            <section className="pp-sim-summary-bar" aria-label="Match Simulator Controls">
              <div className="pp-sim-stats">
                <div className="pp-sim-stat">
                  <span className="muted-text">Current Score</span>
                  <strong className="pp-sim-big">{match ? `${match.runs}/${match.wickets}` : '—'}</strong>
                </div>
                <span className="pp-sim-divider" aria-hidden="true" />
                <div className="pp-sim-stat">
                  <span className="muted-text">Overs</span>
                  <strong className="pp-sim-big">{match ? match.overs : '—'}</strong>
                </div>
                <span className="pp-sim-divider" aria-hidden="true" />
                <div className="pp-sim-stat">
                  <span className="muted-text">
                    {match?.innings === 2 ? 'Chase' : 'Innings'}
                  </span>
                  <strong className="pp-sim-chase">
                    {match?.innings === 2 && runsNeeded !== null
                      ? `${runsNeeded} NEEDED FROM ${ballsRemaining} BALLS`
                      : `GAME #${match?.game_number ?? 1} · INN ${match?.innings ?? 1}`}
                  </strong>
                </div>
              </div>

              <button
                type="button"
                className="pp-sim-cta"
                disabled={simulating || !match}
                onClick={() => void handleSimulateNextBall()}
              >
                ▶ {simulating ? 'SIMULATING...' : 'SIMULATE NEXT BALL'}
              </button>
            </section>

            {simFeedback ? (
              <div
                className={simFeedback.kind === 'err' ? 'pp-error-box' : 'pp-success-box'}
                role="status"
              >
                {simFeedback.text}
              </div>
            ) : null}

            <section className="pp-admin-panel" aria-label="Recent Deliveries">
              <h2 style={{ margin: '0 0 0.85rem', fontSize: '1.05rem' }}>Recent Deliveries</h2>
              <div className="table-scroll">
                <table className="pp-admin-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Over</th>
                      <th>Ball</th>
                      <th>Result</th>
                      <th>Runs</th>
                      <th>Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentBalls.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="muted-text">No deliveries yet.</td>
                      </tr>
                    ) : (
                      recentBalls.map((b) => (
                        <tr key={b.seq}>
                          <td>{b.seq}</td>
                          <td>{b.over - 1}.{b.ball_in_over}</td>
                          <td>{b.ball_in_over}</td>
                          <td>
                            <span
                              className={`pp-res-pill ${
                                b.is_wicket
                                  ? 'is-wicket'
                                  : b.batter_runs === 4 || b.batter_runs === 6
                                    ? 'is-boundary'
                                    : ''
                              }`}
                            >
                              {getBallMarkerLabel(b)}
                            </span>
                          </td>
                          <td>{b.total_runs}</td>
                          <td><strong>{b.score.runs}/{b.score.wickets}</strong></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        ) : null}
      </main>
    </div>
  );
}
