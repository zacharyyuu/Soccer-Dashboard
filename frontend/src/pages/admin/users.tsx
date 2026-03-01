import { useState, useEffect, useCallback } from 'react';
import AdminPageWrapper from '@/components/admin/AdminPageWrapper';
import DataTable from '@/components/admin/DataTable';
import ConfirmModal from '@/components/admin/ConfirmModal';
import StatCard from '@/components/admin/StatCard';
import type { Column } from '@/components/admin/DataTable';
import { adminAPI, playersAPI, teamsAPI } from '@/lib/api';
import type { UserWithAccessCode, UserRole, Player, Team } from '@/lib/firebase/types';
import {
  Users,
  Clock,
  UserX,
  Check,
  X,
  Copy,
  MoreVertical,
  Edit3,
  Shield,
  Trash2,
  RefreshCw,
  RotateCcw,
  CheckCircle,
} from 'lucide-react';

type Tab = 'pending' | 'active' | 'deactivated';

const ROLE_COLORS: Record<UserRole, string> = {
  admin: 'bg-purple-500/15 text-purple-400',
  coach: 'bg-blaze-blue/15 text-blaze-blue',
  player: 'bg-blaze-green/15 text-blaze-green',
  analyst: 'bg-orange-500/15 text-orange-400',
};

function formatDate(dateString: string | null): string {
  if (!dateString) return '-';
  const d = new Date(dateString);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function UsersPage() {
  const [tab, setTab] = useState<Tab>('pending');
  const [pendingUsers, setPendingUsers] = useState<UserWithAccessCode[]>([]);
  const [activeUsers, setActiveUsers] = useState<UserWithAccessCode[]>([]);
  const [deactivatedUsers, setDeactivatedUsers] = useState<UserWithAccessCode[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  // Stats
  const [userStats, setUserStats] = useState<{ byRole: Record<string, number>; byStatus: Record<string, number> } | null>(null);

  // Modals
  const [approvalModal, setApprovalModal] = useState<{ open: boolean; user: UserWithAccessCode | null }>({ open: false, user: null });
  const [approvalRole, setApprovalRole] = useState<UserRole>('player');
  const [approvalPlayerId, setApprovalPlayerId] = useState<string>('');

  const [editModal, setEditModal] = useState<{ open: boolean; user: UserWithAccessCode | null }>({ open: false, user: null });
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('player');
  const [editTeam, setEditTeam] = useState('');
  const [editPlayerId, setEditPlayerId] = useState('');

  const [confirmModal, setConfirmModal] = useState<{
    open: boolean;
    title: string;
    message: string;
    variant: 'danger' | 'warning' | 'info';
    confirmLabel: string;
    onConfirm: () => void;
  }>({ open: false, title: '', message: '', variant: 'info', confirmLabel: 'Confirm', onConfirm: () => {} });

  // Dropdown for row actions
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);

  // Copied access code feedback
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [pending, active, deactivated, allPlayers, allTeams, stats] = await Promise.all([
        adminAPI.getPendingRegistrations(),
        adminAPI.getUsers({ status: 'approved' }),
        adminAPI.getUsers({ status: 'deactivated' }),
        playersAPI.getAll(),
        teamsAPI.getAll(),
        adminAPI.getUserStats(),
      ]);
      setPendingUsers(pending as UserWithAccessCode[]);
      setActiveUsers(active);
      setDeactivatedUsers(deactivated);
      setPlayers(allPlayers);
      setTeams(allTeams);
      setUserStats(stats);
    } catch (err) {
      console.error('Failed to load user data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!openDropdown) return;
    const handleClick = () => setOpenDropdown(null);
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, [openDropdown]);

  // --- Handlers ---

  const handleApprove = async () => {
    if (!approvalModal.user) return;
    try {
      setActionLoading(true);
      await adminAPI.approveRegistration(approvalModal.user.id, {
        role: approvalRole,
        playerId: approvalPlayerId || undefined,
      });
      setApprovalModal({ open: false, user: null });
      setApprovalRole('player');
      setApprovalPlayerId('');
      await loadData();
    } catch (err) {
      console.error('Failed to approve user:', err);
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async (user: UserWithAccessCode) => {
    setConfirmModal({
      open: true,
      title: 'Reject Registration?',
      message: `Reject the registration for ${user.name} (${user.email})?`,
      variant: 'danger',
      confirmLabel: 'Reject',
      onConfirm: async () => {
        try {
          setActionLoading(true);
          await adminAPI.rejectRegistration(user.id);
          setConfirmModal((prev) => ({ ...prev, open: false }));
          await loadData();
        } catch (err) {
          console.error('Failed to reject user:', err);
        } finally {
          setActionLoading(false);
        }
      },
    });
  };

  const handleSaveEdit = async () => {
    if (!editModal.user) return;
    try {
      setActionLoading(true);
      await adminAPI.updateUserProfile(editModal.user.id, {
        name: editName,
        email: editEmail,
        role: editRole,
        team: editTeam || null,
        playerId: editPlayerId || null,
      });
      setEditModal({ open: false, user: null });
      await loadData();
    } catch (err) {
      console.error('Failed to update user:', err);
    } finally {
      setActionLoading(false);
    }
  };

  const openEditModal = (user: UserWithAccessCode) => {
    setEditName(user.name);
    setEditEmail(user.email);
    setEditRole(user.role);
    setEditTeam(user.team || '');
    setEditPlayerId(user.playerId || '');
    setEditModal({ open: true, user });
    setOpenDropdown(null);
  };

  const handleDeactivate = (user: UserWithAccessCode) => {
    setOpenDropdown(null);
    setConfirmModal({
      open: true,
      title: 'Deactivate User?',
      message: `Deactivate ${user.name}? They will lose access to the platform.`,
      variant: 'warning',
      confirmLabel: 'Deactivate',
      onConfirm: async () => {
        try {
          setActionLoading(true);
          await adminAPI.deactivateUser(user.id);
          setConfirmModal((prev) => ({ ...prev, open: false }));
          await loadData();
        } catch (err) {
          console.error('Failed to deactivate user:', err);
        } finally {
          setActionLoading(false);
        }
      },
    });
  };

  const handleReactivate = async (user: UserWithAccessCode) => {
    try {
      setActionLoading(true);
      await adminAPI.reactivateUser(user.id);
      await loadData();
    } catch (err) {
      console.error('Failed to reactivate user:', err);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRegenCode = (user: UserWithAccessCode) => {
    setOpenDropdown(null);
    setConfirmModal({
      open: true,
      title: 'Regenerate Access Code?',
      message: `Generate a new access code for ${user.name}? The current code will stop working.`,
      variant: 'warning',
      confirmLabel: 'Regenerate',
      onConfirm: async () => {
        try {
          setActionLoading(true);
          await adminAPI.regenerateCode(user.id);
          setConfirmModal((prev) => ({ ...prev, open: false }));
          await loadData();
        } catch (err) {
          console.error('Failed to regenerate code:', err);
        } finally {
          setActionLoading(false);
        }
      },
    });
  };

  const handleDelete = (user: UserWithAccessCode) => {
    setOpenDropdown(null);
    setConfirmModal({
      open: true,
      title: 'Delete User?',
      message: `Permanently delete ${user.name}? This action cannot be undone.`,
      variant: 'danger',
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          setActionLoading(true);
          await adminAPI.deleteUser(user.id);
          setConfirmModal((prev) => ({ ...prev, open: false }));
          await loadData();
        } catch (err) {
          console.error('Failed to delete user:', err);
        } finally {
          setActionLoading(false);
        }
      },
    });
  };

  const copyAccessCode = (userId: string, code: string | null) => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCopiedId(userId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // --- Column definitions ---

  const pendingColumns: Column<UserWithAccessCode>[] = [
    {
      key: 'name',
      label: 'User',
      sortable: true,
      render: (item) => (
        <div>
          <p className="font-medium text-blaze-text">{item.name}</p>
          <p className="text-xs text-blaze-text-muted">{item.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      label: 'Requested Role',
      sortable: true,
      render: (item) => (
        <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${ROLE_COLORS[item.role]}`}>
          {item.role}
        </span>
      ),
    },
    {
      key: 'createdAt',
      label: 'Registered',
      sortable: true,
      render: (item) => (
        <span className="text-blaze-text-secondary text-sm">{formatDate(item.createdAt)}</span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (item) => (
        <div className="flex items-center gap-2">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setApprovalRole(item.role || 'player');
              setApprovalPlayerId('');
              setApprovalModal({ open: true, user: item });
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blaze-green/15 text-blaze-green border border-blaze-green/20 rounded-lg hover:bg-blaze-green/25 transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            Approve
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleReject(item);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-red-500/15 text-red-400 border border-red-500/20 rounded-lg hover:bg-red-500/25 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            Reject
          </button>
        </div>
      ),
    },
  ];

  const activeColumns: Column<UserWithAccessCode>[] = [
    {
      key: 'name',
      label: 'Name',
      sortable: true,
      render: (item) => (
        <div>
          <p className="font-medium text-blaze-text">{item.name}</p>
          <p className="text-xs text-blaze-text-muted">{item.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      label: 'Role',
      sortable: true,
      render: (item) => (
        <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${ROLE_COLORS[item.role]}`}>
          {item.role}
        </span>
      ),
    },
    {
      key: 'team',
      label: 'Team',
      sortable: true,
      render: (item) => (
        <span className="text-blaze-text-secondary text-sm">{item.team || '-'}</span>
      ),
    },
    {
      key: 'accessCode',
      label: 'Access Code',
      render: (item) => (
        <div className="flex items-center gap-2">
          <code className="px-2 py-0.5 bg-blaze-surface-light rounded text-xs font-mono text-blaze-text-secondary">
            {item.accessCode || '-'}
          </code>
          {item.accessCode && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                copyAccessCode(item.id, item.accessCode);
              }}
              className="p-1 rounded hover:bg-blaze-surface-light transition-colors"
              title="Copy access code"
            >
              {copiedId === item.id ? (
                <CheckCircle className="w-3.5 h-3.5 text-blaze-green" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-blaze-text-muted" />
              )}
            </button>
          )}
        </div>
      ),
    },
    {
      key: 'lastLogin',
      label: 'Last Login',
      sortable: true,
      render: (item) => (
        <span className="text-blaze-text-secondary text-sm">{formatDate(item.lastLogin)}</span>
      ),
    },
    {
      key: 'actions',
      label: '',
      render: (item) => (
        <div className="relative">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setOpenDropdown(openDropdown === item.id ? null : item.id);
            }}
            className="p-1.5 rounded-lg hover:bg-blaze-surface-light transition-colors"
          >
            <MoreVertical className="w-4 h-4 text-blaze-text-muted" />
          </button>
          {openDropdown === item.id && (
            <div className="absolute right-0 top-8 z-30 w-48 bg-blaze-surface border border-blaze-border rounded-lg shadow-xl py-1">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  openEditModal(item);
                }}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm text-blaze-text hover:bg-blaze-surface-light transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit Profile
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleRegenCode(item);
                }}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm text-blaze-text hover:bg-blaze-surface-light transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Regenerate Code
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeactivate(item);
                }}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm text-yellow-400 hover:bg-blaze-surface-light transition-colors"
              >
                <Shield className="w-3.5 h-3.5" />
                Deactivate
              </button>
              <div className="border-t border-blaze-border my-1" />
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete(item);
                }}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm text-red-400 hover:bg-blaze-surface-light transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </div>
          )}
        </div>
      ),
    },
  ];

  const deactivatedColumns: Column<UserWithAccessCode>[] = [
    {
      key: 'name',
      label: 'User',
      sortable: true,
      render: (item) => (
        <div>
          <p className="font-medium text-blaze-text">{item.name}</p>
          <p className="text-xs text-blaze-text-muted">{item.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      label: 'Role',
      sortable: true,
      render: (item) => (
        <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${ROLE_COLORS[item.role]}`}>
          {item.role}
        </span>
      ),
    },
    {
      key: 'lastLogin',
      label: 'Last Login',
      sortable: true,
      render: (item) => (
        <span className="text-blaze-text-secondary text-sm">{formatDate(item.lastLogin)}</span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (item) => (
        <div className="flex items-center gap-2">
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleReactivate(item);
            }}
            disabled={actionLoading}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blaze-blue/15 text-blaze-blue border border-blaze-blue/20 rounded-lg hover:bg-blaze-blue/25 disabled:opacity-50 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reactivate
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(item);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-red-500/15 text-red-400 border border-red-500/20 rounded-lg hover:bg-red-500/25 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        </div>
      ),
    },
  ];

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: 'pending', label: 'Pending Approvals', count: pendingUsers.length },
    { key: 'active', label: 'Active Users', count: activeUsers.length },
    { key: 'deactivated', label: 'Deactivated', count: deactivatedUsers.length },
  ];

  return (
    <AdminPageWrapper title="Users" subtitle="Manage user accounts and access">
      {/* Stats Row */}
      {userStats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <StatCard
            title="Pending"
            value={userStats.byStatus['pending'] || 0}
            icon={<Clock className="w-5 h-5" />}
            color={(userStats.byStatus['pending'] || 0) > 0 ? 'yellow' : 'green'}
          />
          <StatCard
            title="Active"
            value={userStats.byStatus['approved'] || 0}
            icon={<Users className="w-5 h-5" />}
            color="blue"
          />
          <StatCard
            title="Deactivated"
            value={userStats.byStatus['deactivated'] || 0}
            icon={<UserX className="w-5 h-5" />}
            color="red"
          />
          <StatCard
            title="Total"
            value={Object.values(userStats.byStatus).reduce((a, b) => a + b, 0)}
            icon={<Users className="w-5 h-5" />}
            color="purple"
          />
        </div>
      )}

      {/* Tab Buttons */}
      <div className="flex gap-1 mb-6 bg-blaze-surface rounded-lg border border-blaze-border p-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors ${
              tab === t.key
                ? 'bg-blaze-blue text-white'
                : 'text-blaze-text-secondary hover:text-blaze-text hover:bg-blaze-surface-light'
            }`}
          >
            {t.label}
            <span
              className={`px-1.5 py-0.5 text-xs rounded-full ${
                tab === t.key
                  ? 'bg-white/20 text-white'
                  : 'bg-blaze-surface-light text-blaze-text-muted'
              }`}
            >
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'pending' && (
        <DataTable
          columns={pendingColumns}
          data={pendingUsers}
          searchKeys={['name', 'email']}
          searchPlaceholder="Search pending registrations..."
          loading={loading}
          emptyMessage="No pending registrations"
        />
      )}

      {tab === 'active' && (
        <DataTable
          columns={activeColumns}
          data={activeUsers}
          searchKeys={['name', 'email']}
          searchPlaceholder="Search active users..."
          loading={loading}
          emptyMessage="No active users"
        />
      )}

      {tab === 'deactivated' && (
        <DataTable
          columns={deactivatedColumns}
          data={deactivatedUsers}
          searchKeys={['name', 'email']}
          searchPlaceholder="Search deactivated users..."
          loading={loading}
          emptyMessage="No deactivated users"
        />
      )}

      {/* Approval Modal */}
      {approvalModal.open && approvalModal.user && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={() => !actionLoading && setApprovalModal({ open: false, user: null })}
        >
          <div
            className="bg-blaze-surface rounded-xl border border-blaze-border shadow-xl w-full max-w-md p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold text-blaze-text mb-1">Approve Registration</h3>
            <p className="text-sm text-blaze-text-secondary mb-5">
              Approve <span className="font-medium text-blaze-text">{approvalModal.user.name}</span> ({approvalModal.user.email})
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1.5">
                  Role
                </label>
                <select
                  value={approvalRole}
                  onChange={(e) => setApprovalRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:outline-none focus:ring-2 focus:ring-blaze-blue focus:border-transparent transition-colors"
                >
                  <option value="player">Player</option>
                  <option value="coach">Coach</option>
                  <option value="analyst">Analyst</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1.5">
                  Link Player Profile (optional)
                </label>
                <select
                  value={approvalPlayerId}
                  onChange={(e) => setApprovalPlayerId(e.target.value)}
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:outline-none focus:ring-2 focus:ring-blaze-blue focus:border-transparent transition-colors"
                >
                  <option value="">None</option>
                  {players.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} {p.number ? `(#${p.number})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setApprovalModal({ open: false, user: null })}
                disabled={actionLoading}
                className="flex-1 py-2 px-4 border border-blaze-border text-blaze-text-secondary rounded-lg hover:bg-blaze-surface-light disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleApprove}
                disabled={actionLoading}
                className="flex-1 py-2 px-4 bg-blaze-green text-white font-medium rounded-lg hover:bg-blaze-green/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                {actionLoading && (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                )}
                Approve
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {editModal.open && editModal.user && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={() => !actionLoading && setEditModal({ open: false, user: null })}
        >
          <div
            className="bg-blaze-surface rounded-xl border border-blaze-border shadow-xl w-full max-w-md p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold text-blaze-text mb-1">Edit Profile</h3>
            <p className="text-sm text-blaze-text-secondary mb-5">
              Editing <span className="font-medium text-blaze-text">{editModal.user.name}</span>
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1.5">
                  Name
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:outline-none focus:ring-2 focus:ring-blaze-blue focus:border-transparent transition-colors"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1.5">
                  Email
                </label>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:outline-none focus:ring-2 focus:ring-blaze-blue focus:border-transparent transition-colors"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1.5">
                  Role
                </label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:outline-none focus:ring-2 focus:ring-blaze-blue focus:border-transparent transition-colors"
                >
                  <option value="player">Player</option>
                  <option value="coach">Coach</option>
                  <option value="analyst">Analyst</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1.5">
                  Team
                </label>
                <select
                  value={editTeam}
                  onChange={(e) => setEditTeam(e.target.value)}
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:outline-none focus:ring-2 focus:ring-blaze-blue focus:border-transparent transition-colors"
                >
                  <option value="">None</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1.5">
                  Linked Player Profile
                </label>
                <select
                  value={editPlayerId}
                  onChange={(e) => setEditPlayerId(e.target.value)}
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:outline-none focus:ring-2 focus:ring-blaze-blue focus:border-transparent transition-colors"
                >
                  <option value="">None</option>
                  {players.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} {p.number ? `(#${p.number})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setEditModal({ open: false, user: null })}
                disabled={actionLoading}
                className="flex-1 py-2 px-4 border border-blaze-border text-blaze-text-secondary rounded-lg hover:bg-blaze-surface-light disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveEdit}
                disabled={actionLoading}
                className="flex-1 py-2 px-4 bg-blaze-blue text-white font-medium rounded-lg hover:bg-blaze-blue-light disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                {actionLoading && (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                )}
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Modal */}
      <ConfirmModal
        isOpen={confirmModal.open}
        title={confirmModal.title}
        message={confirmModal.message}
        variant={confirmModal.variant}
        confirmLabel={confirmModal.confirmLabel}
        onConfirm={confirmModal.onConfirm}
        onCancel={() => setConfirmModal((prev) => ({ ...prev, open: false }))}
        loading={actionLoading}
      />
    </AdminPageWrapper>
  );
}
