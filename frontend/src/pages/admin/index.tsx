import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import AdminLayout from '@/components/admin/AdminLayout';
import StatCard from '@/components/admin/StatCard';
import { analyticsService } from '@/lib/firebase/analytics';
import type { UserWithAccessCode, Match } from '@/lib/firebase/types';
import {
  Users,
  Clock,
  UsersRound,
  Calendar,
  User,
  Video,
  UserPlus,
  Plus,
  Bell,
  BarChart3,
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  LineChart, Line,
} from 'recharts';

interface DashboardStats {
  totalUsers: number;
  activeUsers: number;
  pendingApprovals: number;
  totalMatches: number;
  totalPlayers: number;
  totalTeams: number;
  totalVideos: number;
  recentUsers: UserWithAccessCode[];
  recentMatches: Match[];
}

interface DailyCount {
  date: string;
  count: number;
}

function formatDate(dateString: string): string {
  const d = new Date(dateString);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function AdminDashboard() {
  const router = useRouter();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [registrationTrend, setRegistrationTrend] = useState<DailyCount[]>([]);
  const [userActivity, setUserActivity] = useState<DailyCount[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [dashStats, regTrend, actTrend] = await Promise.all([
          analyticsService.getDashboardStats(),
          analyticsService.getRegistrationTrend(30),
          analyticsService.getUserActivity(30),
        ]);
        setStats(dashStats);
        setRegistrationTrend(regTrend);
        setUserActivity(actTrend);
      } catch (err) {
        console.error('Failed to load admin dashboard:', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  return (
    <AdminLayout title="Admin Dashboard" subtitle="Overview of your platform">
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blaze-blue" />
        </div>
      ) : stats ? (
        <div className="space-y-8">
          {/* Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            <StatCard
              title="Total Users"
              value={stats.totalUsers}
              icon={<Users className="w-5 h-5" />}
              color="blue"
              onClick={() => router.push('/admin/users')}
            />
            <StatCard
              title="Pending Approvals"
              value={stats.pendingApprovals}
              icon={<Clock className="w-5 h-5" />}
              color={stats.pendingApprovals > 0 ? 'yellow' : 'green'}
              subtitle={stats.pendingApprovals > 0 ? 'Needs attention' : 'All clear'}
              onClick={() => router.push('/admin/users')}
            />
            <StatCard
              title="Teams"
              value={stats.totalTeams}
              icon={<UsersRound className="w-5 h-5" />}
              color="purple"
              onClick={() => router.push('/admin/teams')}
            />
            <StatCard
              title="Matches"
              value={stats.totalMatches}
              icon={<Calendar className="w-5 h-5" />}
              color="green"
              onClick={() => router.push('/admin/matches')}
            />
            <StatCard
              title="Players"
              value={stats.totalPlayers}
              icon={<User className="w-5 h-5" />}
              color="orange"
            />
            <StatCard
              title="Active Users (30d)"
              value={stats.activeUsers}
              icon={<BarChart3 className="w-5 h-5" />}
              color="blue"
              subtitle={`${stats.totalUsers > 0 ? Math.round((stats.activeUsers / stats.totalUsers) * 100) : 0}% of total`}
            />
            <StatCard
              title="Videos"
              value={stats.totalVideos}
              icon={<Video className="w-5 h-5" />}
              color="red"
            />
          </div>

          {/* Quick Actions */}
          <div className="bg-blaze-surface rounded-xl border border-blaze-border p-5">
            <h2 className="text-lg font-semibold text-blaze-text mb-4">Quick Actions</h2>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => router.push('/admin/users')}
                className="flex items-center gap-2 px-4 py-2 bg-blaze-blue/10 text-blaze-blue border border-blaze-blue/20 rounded-lg hover:bg-blaze-blue/20 transition-colors text-sm font-medium"
              >
                <UserPlus className="w-4 h-4" />
                Approve Users
              </button>
              <button
                onClick={() => router.push('/admin/matches')}
                className="flex items-center gap-2 px-4 py-2 bg-blaze-green/10 text-blaze-green border border-blaze-green/20 rounded-lg hover:bg-blaze-green/20 transition-colors text-sm font-medium"
              >
                <Plus className="w-4 h-4" />
                Add Match
              </button>
              <button
                onClick={() => router.push('/admin/teams')}
                className="flex items-center gap-2 px-4 py-2 bg-purple-500/10 text-purple-400 border border-purple-500/20 rounded-lg hover:bg-purple-500/20 transition-colors text-sm font-medium"
              >
                <UsersRound className="w-4 h-4" />
                Create Team
              </button>
              <button
                onClick={() => router.push('/admin/notifications')}
                className="flex items-center gap-2 px-4 py-2 bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 rounded-lg hover:bg-yellow-500/20 transition-colors text-sm font-medium"
              >
                <Bell className="w-4 h-4" />
                Send Announcement
              </button>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Registration Trend */}
            <div className="bg-blaze-surface rounded-xl border border-blaze-border p-5">
              <h3 className="text-sm font-semibold text-blaze-text mb-4">New Registrations (30 days)</h3>
              {registrationTrend.length > 0 ? (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={registrationTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#999' }} tickFormatter={(v) => v.slice(5)} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#999' }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1a1a2e', border: '1px solid #333', borderRadius: '8px' }}
                      labelStyle={{ color: '#ccc' }}
                    />
                    <Bar dataKey="count" name="Registrations" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[220px] flex items-center justify-center text-blaze-text-muted text-sm">
                  No registrations in the last 30 days
                </div>
              )}
            </div>

            {/* User Activity */}
            <div className="bg-blaze-surface rounded-xl border border-blaze-border p-5">
              <h3 className="text-sm font-semibold text-blaze-text mb-4">User Activity (30 days)</h3>
              {userActivity.length > 0 ? (
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={userActivity}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#999' }} tickFormatter={(v) => v.slice(5)} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#999' }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1a1a2e', border: '1px solid #333', borderRadius: '8px' }}
                      labelStyle={{ color: '#ccc' }}
                    />
                    <Line type="monotone" dataKey="count" name="Logins" stroke="#10b981" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[220px] flex items-center justify-center text-blaze-text-muted text-sm">
                  No login activity in the last 30 days
                </div>
              )}
            </div>
          </div>

          {/* Recent Activity Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Recent Users */}
            <div className="bg-blaze-surface rounded-xl border border-blaze-border overflow-hidden">
              <div className="px-5 py-4 border-b border-blaze-border">
                <h3 className="text-sm font-semibold text-blaze-text">Recent Registrations</h3>
              </div>
              <div className="divide-y divide-blaze-border">
                {stats.recentUsers.length === 0 ? (
                  <div className="py-8 text-center text-blaze-text-muted text-sm">No users yet</div>
                ) : (
                  stats.recentUsers.map((u) => (
                    <div key={u.id} className="flex items-center justify-between px-5 py-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-blaze-blue/15 flex items-center justify-center flex-shrink-0">
                          <User className="w-4 h-4 text-blaze-blue" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-blaze-text truncate">{u.name}</p>
                          <p className="text-xs text-blaze-text-muted">{u.email}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span className={`px-2 py-0.5 text-xs rounded-full ${
                          u.status === 'approved' ? 'bg-blaze-green/15 text-blaze-green' :
                          u.status === 'pending' ? 'bg-yellow-500/15 text-yellow-400' :
                          'bg-red-500/15 text-red-400'
                        }`}>
                          {u.status}
                        </span>
                        <span className="text-xs text-blaze-text-muted">{formatDate(u.createdAt)}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Recent Matches */}
            <div className="bg-blaze-surface rounded-xl border border-blaze-border overflow-hidden">
              <div className="px-5 py-4 border-b border-blaze-border">
                <h3 className="text-sm font-semibold text-blaze-text">Recent Matches</h3>
              </div>
              <div className="divide-y divide-blaze-border">
                {stats.recentMatches.length === 0 ? (
                  <div className="py-8 text-center text-blaze-text-muted text-sm">No matches yet</div>
                ) : (
                  stats.recentMatches.map((m) => (
                    <div key={m.id} className="flex items-center justify-between px-5 py-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-blaze-text truncate">
                          vs {m.opponent}
                        </p>
                        <p className="text-xs text-blaze-text-muted">{m.team || 'No team'}</p>
                      </div>
                      <div className="flex items-center gap-3 flex-shrink-0">
                        <span className="text-sm font-bold text-blaze-text">
                          {m.homeScore} - {m.awayScore}
                        </span>
                        <span className="text-xs text-blaze-text-muted">{formatDate(m.date)}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="text-center py-20 text-blaze-text-secondary">
          Failed to load dashboard data. Please try again.
        </div>
      )}
    </AdminLayout>
  );
}
