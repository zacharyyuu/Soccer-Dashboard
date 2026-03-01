import { useState, useEffect, useCallback } from 'react';
import AdminPageWrapper from '@/components/admin/AdminPageWrapper';
import DataTable from '@/components/admin/DataTable';
import ConfirmModal from '@/components/admin/ConfirmModal';
import type { Column } from '@/components/admin/DataTable';
import {
  adminAPI, seasonsAPI, leagueAPI, scrapingAPI,
} from '@/lib/api';
import type {
  Team, Season, SeasonCreate, UserWithAccessCode,
  LeagueTable, LeagueStandingCreate,
} from '@/lib/firebase/types';
import {
  Plus, Trash2, Copy, Check, ChevronDown, ChevronRight,
  UserMinus, UserPlus, Pencil, X, Shield, Globe, Loader2,
  Trophy, Calendar, Users,
} from 'lucide-react';

const ALL_TEAMS = ['School Varsity', 'YPL U18', 'First Team'];

type TabKey = 'teams' | 'seasons' | 'league';

function formatDate(dateString: string): string {
  const d = new Date(dateString);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Teams Tab
// ---------------------------------------------------------------------------

function TeamsTab() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [users, setUsers] = useState<UserWithAccessCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [newTeamName, setNewTeamName] = useState('');
  const [creating, setCreating] = useState(false);
  const [expandedTeamId, setExpandedTeamId] = useState<string | null>(null);
  const [teamMembers, setTeamMembers] = useState<Record<string, Array<{ id: string; name: string; email: string; role: string }>>>({});
  const [membersLoading, setMembersLoading] = useState<string | null>(null);
  const [addMemberUserId, setAddMemberUserId] = useState<Record<string, string>>({});
  const [addingMember, setAddingMember] = useState<string | null>(null);
  const [removingMember, setRemovingMember] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Team | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadTeams = useCallback(async () => {
    try {
      setLoading(true);
      const [t, u] = await Promise.all([adminAPI.getTeams(), adminAPI.getUsers()]);
      setTeams(t);
      setUsers(u);
    } catch (err) {
      console.error('Failed to load teams:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadTeams(); }, [loadTeams]);

  const handleCreate = async () => {
    const name = newTeamName.trim();
    if (!name) return;
    try {
      setCreating(true);
      const team = await adminAPI.createTeam(name);
      setTeams(prev => [...prev, team]);
      setNewTeamName('');
    } catch (err) {
      console.error('Failed to create team:', err);
    } finally {
      setCreating(false);
    }
  };

  const handleCopyCode = (teamId: string, code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedId(teamId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const toggleExpand = async (teamId: string) => {
    if (expandedTeamId === teamId) {
      setExpandedTeamId(null);
      return;
    }
    setExpandedTeamId(teamId);
    if (!teamMembers[teamId]) {
      try {
        setMembersLoading(teamId);
        const result = await adminAPI.getTeamMembers(teamId);
        setTeamMembers(prev => ({ ...prev, [teamId]: result.members }));
      } catch (err) {
        console.error('Failed to load members:', err);
      } finally {
        setMembersLoading(null);
      }
    }
  };

  const handleAddMember = async (teamId: string) => {
    const userId = addMemberUserId[teamId];
    if (!userId) return;
    try {
      setAddingMember(teamId);
      const user = users.find(u => u.id === userId);
      await adminAPI.addMemberToTeam(teamId, userId, user?.role || 'player');
      const result = await adminAPI.getTeamMembers(teamId);
      setTeamMembers(prev => ({ ...prev, [teamId]: result.members }));
      setAddMemberUserId(prev => ({ ...prev, [teamId]: '' }));
    } catch (err) {
      console.error('Failed to add member:', err);
    } finally {
      setAddingMember(null);
    }
  };

  const handleRemoveMember = async (teamId: string, userId: string) => {
    try {
      setRemovingMember(userId);
      await adminAPI.removeMemberFromTeam(teamId, userId);
      setTeamMembers(prev => ({
        ...prev,
        [teamId]: (prev[teamId] || []).filter(m => m.id !== userId),
      }));
    } catch (err) {
      console.error('Failed to remove member:', err);
    } finally {
      setRemovingMember(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await adminAPI.deleteTeam(deleteTarget.id);
      setTeams(prev => prev.filter(t => t.id !== deleteTarget.id));
      if (expandedTeamId === deleteTarget.id) setExpandedTeamId(null);
      setDeleteTarget(null);
    } catch (err) {
      console.error('Failed to delete team:', err);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blaze-blue" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Create Team */}
      <div className="flex gap-3">
        <input
          type="text"
          value={newTeamName}
          onChange={e => setNewTeamName(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleCreate()}
          placeholder="New team name..."
          className="flex-1 px-4 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text placeholder-blaze-text-muted focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
        />
        <button
          onClick={handleCreate}
          disabled={creating || !newTeamName.trim()}
          className="flex items-center gap-2 px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          Create Team
        </button>
      </div>

      {/* Teams List */}
      <div className="bg-blaze-surface rounded-xl border border-blaze-border overflow-hidden">
        <table className="min-w-full">
          <thead className="bg-blaze-surface-light">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase tracking-wider w-8" />
              <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase tracking-wider">Name</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase tracking-wider">Team Code</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase tracking-wider">Created</th>
              <th className="px-6 py-3 text-right text-xs font-medium text-blaze-text-secondary uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-blaze-border">
            {teams.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-blaze-text-secondary">
                  No teams yet. Create one above.
                </td>
              </tr>
            ) : (
              teams.map(team => (
                <TeamRow
                  key={team.id}
                  team={team}
                  expanded={expandedTeamId === team.id}
                  members={teamMembers[team.id] || []}
                  membersLoading={membersLoading === team.id}
                  users={users}
                  addMemberUserId={addMemberUserId[team.id] || ''}
                  addingMember={addingMember === team.id}
                  removingMember={removingMember}
                  copiedId={copiedId}
                  onToggle={() => toggleExpand(team.id)}
                  onCopyCode={() => handleCopyCode(team.id, team.teamCode)}
                  onDelete={() => setDeleteTarget(team)}
                  onAddMemberChange={val => setAddMemberUserId(prev => ({ ...prev, [team.id]: val }))}
                  onAddMember={() => handleAddMember(team.id)}
                  onRemoveMember={userId => handleRemoveMember(team.id, userId)}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      <ConfirmModal
        isOpen={!!deleteTarget}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        title="Delete Team"
        message={`Are you sure you want to delete "${deleteTarget?.name}"? This will also remove all team members. This action cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}

interface TeamRowProps {
  team: Team;
  expanded: boolean;
  members: Array<{ id: string; name: string; email: string; role: string }>;
  membersLoading: boolean;
  users: UserWithAccessCode[];
  addMemberUserId: string;
  addingMember: boolean;
  removingMember: string | null;
  copiedId: string | null;
  onToggle: () => void;
  onCopyCode: () => void;
  onDelete: () => void;
  onAddMemberChange: (val: string) => void;
  onAddMember: () => void;
  onRemoveMember: (userId: string) => void;
}

function TeamRow({
  team, expanded, members, membersLoading, users,
  addMemberUserId, addingMember, removingMember, copiedId,
  onToggle, onCopyCode, onDelete, onAddMemberChange, onAddMember, onRemoveMember,
}: TeamRowProps) {
  const memberIds = new Set(members.map(m => m.id));
  const availableUsers = users.filter(u => !memberIds.has(u.id) && u.status === 'approved');

  return (
    <>
      <tr
        className="cursor-pointer hover:bg-blaze-surface-light transition-colors"
        onClick={onToggle}
      >
        <td className="px-6 py-4 text-sm text-blaze-text">
          {expanded ? (
            <ChevronDown className="w-4 h-4 text-blaze-text-secondary" />
          ) : (
            <ChevronRight className="w-4 h-4 text-blaze-text-secondary" />
          )}
        </td>
        <td className="px-6 py-4 text-sm font-medium text-blaze-text">{team.name}</td>
        <td className="px-6 py-4 text-sm text-blaze-text">
          <span className="inline-flex items-center gap-2">
            <code className="px-2 py-0.5 bg-blaze-surface-light rounded text-xs font-mono text-blaze-text-secondary">
              {team.teamCode}
            </code>
            <button
              onClick={e => { e.stopPropagation(); onCopyCode(); }}
              className="p-1 rounded hover:bg-blaze-surface-light transition-colors"
              title="Copy team code"
            >
              {copiedId === team.id ? (
                <Check className="w-3.5 h-3.5 text-blaze-green" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-blaze-text-muted" />
              )}
            </button>
          </span>
        </td>
        <td className="px-6 py-4 text-sm text-blaze-text-secondary">{formatDate(team.createdAt)}</td>
        <td className="px-6 py-4 text-right">
          <button
            onClick={e => { e.stopPropagation(); onDelete(); }}
            className="p-1.5 rounded hover:bg-red-500/15 text-blaze-text-muted hover:text-red-500 transition-colors"
            title="Delete team"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </td>
      </tr>
      {expanded && (
        <tr>
          <td colSpan={5} className="px-6 py-4 bg-blaze-bg/50">
            {membersLoading ? (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="w-5 h-5 animate-spin text-blaze-text-secondary" />
              </div>
            ) : (
              <div className="space-y-4">
                <h4 className="text-sm font-semibold text-blaze-text">
                  Members ({members.length})
                </h4>

                {/* Members list */}
                {members.length === 0 ? (
                  <p className="text-sm text-blaze-text-muted py-2">No members yet.</p>
                ) : (
                  <div className="space-y-2">
                    {members.map(member => (
                      <div
                        key={member.id}
                        className="flex items-center justify-between px-4 py-2.5 bg-blaze-surface rounded-lg border border-blaze-border"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-blaze-blue/15 flex items-center justify-center flex-shrink-0">
                            <Shield className="w-4 h-4 text-blaze-blue" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-blaze-text truncate">{member.name}</p>
                            <p className="text-xs text-blaze-text-muted truncate">{member.email}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 flex-shrink-0">
                          <span className={`px-2 py-0.5 text-xs rounded-full ${
                            member.role === 'admin' ? 'bg-purple-500/15 text-purple-400' :
                            member.role === 'coach' ? 'bg-blaze-blue/15 text-blaze-blue' :
                            member.role === 'analyst' ? 'bg-yellow-500/15 text-yellow-400' :
                            'bg-blaze-green/15 text-blaze-green'
                          }`}>
                            {member.role}
                          </span>
                          <button
                            onClick={() => onRemoveMember(member.id)}
                            disabled={removingMember === member.id}
                            className="p-1 rounded hover:bg-red-500/15 text-blaze-text-muted hover:text-red-500 disabled:opacity-50 transition-colors"
                            title="Remove from team"
                          >
                            {removingMember === member.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <UserMinus className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add member */}
                <div className="flex gap-2 pt-2">
                  <select
                    value={addMemberUserId}
                    onChange={e => onAddMemberChange(e.target.value)}
                    className="flex-1 px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text text-sm focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                  >
                    <option value="">Select a user to add...</option>
                    {availableUsers.map(u => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.email}) - {u.role}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={onAddMember}
                    disabled={!addMemberUserId || addingMember}
                    className="flex items-center gap-1.5 px-3 py-2 bg-blaze-blue text-white text-sm rounded-lg hover:bg-blaze-blue-light disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    {addingMember ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <UserPlus className="w-4 h-4" />
                    )}
                    Add
                  </button>
                </div>
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Seasons Tab
// ---------------------------------------------------------------------------

function SeasonsTab() {
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingSeason, setEditingSeason] = useState<Season | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Season | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<SeasonCreate>({ name: '', startDate: '', endDate: '', isActive: false });

  const loadSeasons = useCallback(async () => {
    try {
      setLoading(true);
      const data = await seasonsAPI.getAll();
      setSeasons(data);
    } catch (err) {
      console.error('Failed to load seasons:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadSeasons(); }, [loadSeasons]);

  const openCreate = () => {
    setEditingSeason(null);
    setForm({ name: '', startDate: '', endDate: '', isActive: false });
    setShowModal(true);
  };

  const openEdit = (season: Season) => {
    setEditingSeason(season);
    setForm({
      name: season.name,
      startDate: season.startDate,
      endDate: season.endDate,
      isActive: season.isActive,
      teamId: season.teamId ?? undefined,
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.name.trim() || !form.startDate || !form.endDate) return;
    try {
      setSaving(true);
      if (editingSeason) {
        const updated = await seasonsAPI.update(editingSeason.id, form);
        setSeasons(prev => prev.map(s => s.id === updated.id ? updated : s));
      } else {
        const created = await seasonsAPI.create(form);
        setSeasons(prev => [created, ...prev]);
      }
      setShowModal(false);
    } catch (err) {
      console.error('Failed to save season:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await seasonsAPI.delete(deleteTarget.id);
      setSeasons(prev => prev.filter(s => s.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      console.error('Failed to delete season:', err);
    } finally {
      setDeleting(false);
    }
  };

  const columns: Column<Season>[] = [
    { key: 'name', label: 'Name', sortable: true },
    {
      key: 'startDate',
      label: 'Start Date',
      sortable: true,
      render: (s) => formatDate(s.startDate),
    },
    {
      key: 'endDate',
      label: 'End Date',
      sortable: true,
      render: (s) => formatDate(s.endDate),
    },
    {
      key: 'isActive',
      label: 'Active',
      render: (s) => (
        <span className={`px-2 py-0.5 text-xs rounded-full ${
          s.isActive
            ? 'bg-blaze-green/15 text-blaze-green'
            : 'bg-blaze-surface-light text-blaze-text-muted'
        }`}>
          {s.isActive ? 'Active' : 'Inactive'}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (s) => (
        <div className="flex items-center gap-1 justify-end">
          <button
            onClick={(e) => { e.stopPropagation(); openEdit(s); }}
            className="p-1.5 rounded hover:bg-blaze-surface-light text-blaze-text-muted hover:text-blaze-text transition-colors"
            title="Edit season"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); setDeleteTarget(s); }}
            className="p-1.5 rounded hover:bg-red-500/15 text-blaze-text-muted hover:text-red-500 transition-colors"
            title="Delete season"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <button
          onClick={openCreate}
          className="flex items-center gap-2 px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light transition-colors"
        >
          <Plus className="w-4 h-4" />
          New Season
        </button>
      </div>

      <DataTable
        columns={columns}
        data={seasons}
        loading={loading}
        searchKeys={['name']}
        searchPlaceholder="Search seasons..."
        emptyMessage="No seasons yet"
      />

      {/* Create/Edit Modal */}
      {showModal && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={() => !saving && setShowModal(false)}
        >
          <div
            className="bg-blaze-surface rounded-xl border border-blaze-border shadow-xl w-full max-w-md p-6"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-blaze-text">
                {editingSeason ? 'Edit Season' : 'New Season'}
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="p-1 rounded hover:bg-blaze-surface-light text-blaze-text-muted transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Name</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={e => setForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g. 2025/26 Season"
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text placeholder-blaze-text-muted focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Start Date</label>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={e => setForm(prev => ({ ...prev, startDate: e.target.value }))}
                    className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">End Date</label>
                  <input
                    type="date"
                    value={form.endDate}
                    onChange={e => setForm(prev => ({ ...prev, endDate: e.target.value }))}
                    className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                  />
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setForm(prev => ({ ...prev, isActive: !prev.isActive }))}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    form.isActive ? 'bg-blaze-green' : 'bg-blaze-surface-light border border-blaze-border'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      form.isActive ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
                <span className="text-sm text-blaze-text-secondary">Active Season</span>
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowModal(false)}
                disabled={saving}
                className="flex-1 py-2 px-4 border border-blaze-border text-blaze-text-secondary rounded-lg hover:bg-blaze-surface-light disabled:opacity-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving || !form.name.trim() || !form.startDate || !form.endDate}
                className="flex-1 py-2 px-4 bg-blaze-blue text-white font-medium rounded-lg hover:bg-blaze-blue-light disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                {editingSeason ? 'Save Changes' : 'Create Season'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={!!deleteTarget}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        title="Delete Season"
        message={`Are you sure you want to delete "${deleteTarget?.name}"? Fixtures associated with this season will remain but lose their season reference.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// League Config Tab
// ---------------------------------------------------------------------------

interface StandingRow {
  position: number;
  teamName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  isOurTeam: boolean;
}

function emptyStandingRow(pos: number): StandingRow {
  return {
    position: pos,
    teamName: '',
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    goalDifference: 0,
    points: 0,
    isOurTeam: false,
  };
}

function LeagueConfigTab() {
  const [tables, setTables] = useState<LeagueTable[]>([]);
  const [loading, setLoading] = useState(true);

  // Create/Edit modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingTable, setEditingTable] = useState<LeagueTable | null>(null);
  const [leagueForm, setLeagueForm] = useState({ ourTeam: '', leagueName: '', scrapeUrl: '' });
  const [savingTable, setSavingTable] = useState(false);

  // Delete
  const [deleteTarget, setDeleteTarget] = useState<LeagueTable | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Standings editor
  const [standingsTable, setStandingsTable] = useState<LeagueTable | null>(null);
  const [standingsRows, setStandingsRows] = useState<StandingRow[]>([]);
  const [savingStandings, setSavingStandings] = useState(false);

  // Scrape modal
  const [scrapeTable, setScrapeTable] = useState<LeagueTable | null>(null);
  const [scrapeUrl, setScrapeUrl] = useState('');
  const [scrapeOurTeam, setScrapeOurTeam] = useState('');
  const [scrapeDropdown, setScrapeDropdown] = useState('');
  const [scraping, setScraping] = useState(false);
  const [scrapeMessage, setScrapeMessage] = useState('');

  const loadTables = useCallback(async () => {
    try {
      setLoading(true);
      const data = await leagueAPI.getTables();
      setTables(data);
    } catch (err) {
      console.error('Failed to load league tables:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadTables(); }, [loadTables]);

  const openCreateTable = () => {
    setEditingTable(null);
    setLeagueForm({ ourTeam: '', leagueName: '', scrapeUrl: '' });
    setShowEditModal(true);
  };

  const openEditTable = (table: LeagueTable) => {
    setEditingTable(table);
    setLeagueForm({
      ourTeam: table.ourTeam,
      leagueName: table.leagueName,
      scrapeUrl: table.scrapeUrl || '',
    });
    setShowEditModal(true);
  };

  const handleSaveTable = async () => {
    if (!leagueForm.ourTeam || !leagueForm.leagueName) return;
    try {
      setSavingTable(true);
      if (editingTable) {
        const updated = await leagueAPI.updateTable(editingTable.id, {
          ourTeam: leagueForm.ourTeam,
          leagueName: leagueForm.leagueName,
          scrapeUrl: leagueForm.scrapeUrl || undefined,
        });
        setTables(prev => prev.map(t => t.id === updated.id ? updated : t));
      } else {
        const created = await leagueAPI.createTable({
          ourTeam: leagueForm.ourTeam,
          leagueName: leagueForm.leagueName,
          scrapeUrl: leagueForm.scrapeUrl || undefined,
        });
        setTables(prev => [...prev, created]);
      }
      setShowEditModal(false);
    } catch (err) {
      console.error('Failed to save league table:', err);
    } finally {
      setSavingTable(false);
    }
  };

  const handleDeleteTable = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await leagueAPI.deleteTable(deleteTarget.id);
      setTables(prev => prev.filter(t => t.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      console.error('Failed to delete league table:', err);
    } finally {
      setDeleting(false);
    }
  };

  const openStandings = (table: LeagueTable) => {
    setStandingsTable(table);
    if (table.standings.length > 0) {
      setStandingsRows(table.standings.map(s => ({
        position: s.position,
        teamName: s.teamName,
        played: s.played,
        won: s.won,
        drawn: s.drawn,
        lost: s.lost,
        goalsFor: s.goalsFor,
        goalsAgainst: s.goalsAgainst,
        goalDifference: s.goalDifference,
        points: s.points,
        isOurTeam: s.isOurTeam,
      })));
    } else {
      setStandingsRows([emptyStandingRow(1)]);
    }
  };

  const handleStandingChange = (index: number, field: keyof StandingRow, value: string | number | boolean) => {
    setStandingsRows(prev => {
      const rows = [...prev];
      rows[index] = { ...rows[index], [field]: value };
      return rows;
    });
  };

  const addStandingRow = () => {
    setStandingsRows(prev => [...prev, emptyStandingRow(prev.length + 1)]);
  };

  const removeStandingRow = (index: number) => {
    setStandingsRows(prev => {
      const rows = prev.filter((_, i) => i !== index);
      return rows.map((r, i) => ({ ...r, position: i + 1 }));
    });
  };

  const handleSaveStandings = async () => {
    if (!standingsTable) return;
    try {
      setSavingStandings(true);
      const standings: LeagueStandingCreate[] = standingsRows.map(r => ({
        position: r.position,
        teamName: r.teamName,
        played: r.played,
        won: r.won,
        drawn: r.drawn,
        lost: r.lost,
        goalsFor: r.goalsFor,
        goalsAgainst: r.goalsAgainst,
        goalDifference: r.goalDifference,
        points: r.points,
        isOurTeam: r.isOurTeam,
      }));
      const updated = await leagueAPI.updateStandings(standingsTable.id, standings);
      setTables(prev => prev.map(t => t.id === updated.id ? updated : t));
      setStandingsTable(null);
    } catch (err) {
      console.error('Failed to save standings:', err);
    } finally {
      setSavingStandings(false);
    }
  };

  const openScrape = (table: LeagueTable) => {
    setScrapeTable(table);
    setScrapeUrl(table.scrapeUrl || '');
    setScrapeOurTeam(table.ourTeam || '');
    setScrapeDropdown('');
    setScrapeMessage('');
  };

  const handleScrape = async () => {
    if (!scrapeTable || !scrapeUrl) return;
    try {
      setScraping(true);
      setScrapeMessage('');
      await scrapingAPI.scrapeStandings(
        scrapeTable.id,
        scrapeUrl,
        scrapeOurTeam || undefined,
        scrapeDropdown || undefined,
      );
      setScrapeMessage('Standings scraped successfully!');
      // Refresh the table data
      const refreshed = await leagueAPI.getTables();
      setTables(refreshed);
    } catch (err: any) {
      setScrapeMessage(`Error: ${err.message || 'Scrape failed'}`);
    } finally {
      setScraping(false);
    }
  };

  // Group tables by team
  const tablesByTeam = tables.reduce<Record<string, LeagueTable[]>>((acc, table) => {
    const key = table.ourTeam || 'Unassigned';
    if (!acc[key]) acc[key] = [];
    acc[key].push(table);
    return acc;
  }, {});

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blaze-blue" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <button
          onClick={openCreateTable}
          className="flex items-center gap-2 px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light transition-colors"
        >
          <Plus className="w-4 h-4" />
          New League Table
        </button>
      </div>

      {tables.length === 0 ? (
        <div className="bg-blaze-surface rounded-xl border border-blaze-border p-12 text-center text-blaze-text-secondary">
          No league tables configured yet.
        </div>
      ) : (
        Object.entries(tablesByTeam).map(([teamName, teamTables]) => (
          <div key={teamName} className="space-y-3">
            <h3 className="text-sm font-semibold text-blaze-text-secondary uppercase tracking-wider">{teamName}</h3>
            <div className="space-y-3">
              {teamTables.map(table => (
                <div key={table.id} className="bg-blaze-surface rounded-xl border border-blaze-border p-5">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h4 className="font-semibold text-blaze-text">{table.leagueName}</h4>
                      <p className="text-xs text-blaze-text-muted mt-0.5">
                        {table.standings.length} teams | Updated {formatDate(table.updatedAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => openScrape(table)}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text-secondary hover:text-blaze-text transition-colors"
                      >
                        <Globe className="w-3.5 h-3.5" />
                        Scrape
                      </button>
                      <button
                        onClick={() => openStandings(table)}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text-secondary hover:text-blaze-text transition-colors"
                      >
                        <Trophy className="w-3.5 h-3.5" />
                        Standings
                      </button>
                      <button
                        onClick={() => openEditTable(table)}
                        className="p-1.5 rounded hover:bg-blaze-surface-light text-blaze-text-muted hover:text-blaze-text transition-colors"
                        title="Edit"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setDeleteTarget(table)}
                        className="p-1.5 rounded hover:bg-red-500/15 text-blaze-text-muted hover:text-red-500 transition-colors"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Mini standings preview */}
                  {table.standings.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="min-w-full text-xs">
                        <thead>
                          <tr className="text-blaze-text-muted">
                            <th className="text-left py-1 pr-3">#</th>
                            <th className="text-left py-1 pr-3">Team</th>
                            <th className="text-center py-1 px-1.5">P</th>
                            <th className="text-center py-1 px-1.5">W</th>
                            <th className="text-center py-1 px-1.5">D</th>
                            <th className="text-center py-1 px-1.5">L</th>
                            <th className="text-center py-1 px-1.5">GD</th>
                            <th className="text-center py-1 px-1.5 font-semibold">Pts</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-blaze-border/50">
                          {table.standings.map(s => (
                            <tr key={s.id} className={s.isOurTeam ? 'text-blaze-blue font-medium' : 'text-blaze-text-secondary'}>
                              <td className="py-1 pr-3">{s.position}</td>
                              <td className="py-1 pr-3">{s.teamName}</td>
                              <td className="py-1 px-1.5 text-center">{s.played}</td>
                              <td className="py-1 px-1.5 text-center">{s.won}</td>
                              <td className="py-1 px-1.5 text-center">{s.drawn}</td>
                              <td className="py-1 px-1.5 text-center">{s.lost}</td>
                              <td className="py-1 px-1.5 text-center">{s.goalDifference}</td>
                              <td className="py-1 px-1.5 text-center font-semibold">{s.points}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))
      )}

      {/* Create/Edit League Table Modal */}
      {showEditModal && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={() => !savingTable && setShowEditModal(false)}
        >
          <div
            className="bg-blaze-surface rounded-xl border border-blaze-border shadow-xl w-full max-w-md p-6"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-blaze-text">
                {editingTable ? 'Edit League Table' : 'New League Table'}
              </h3>
              <button
                onClick={() => setShowEditModal(false)}
                className="p-1 rounded hover:bg-blaze-surface-light text-blaze-text-muted transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Our Team</label>
                <select
                  value={leagueForm.ourTeam}
                  onChange={e => setLeagueForm(prev => ({ ...prev, ourTeam: e.target.value }))}
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                >
                  <option value="">Select team...</option>
                  {ALL_TEAMS.map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">League Name</label>
                <input
                  type="text"
                  value={leagueForm.leagueName}
                  onChange={e => setLeagueForm(prev => ({ ...prev, leagueName: e.target.value }))}
                  placeholder="e.g. Premier League"
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text placeholder-blaze-text-muted focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Scrape URL (optional)</label>
                <input
                  type="url"
                  value={leagueForm.scrapeUrl}
                  onChange={e => setLeagueForm(prev => ({ ...prev, scrapeUrl: e.target.value }))}
                  placeholder="https://..."
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text placeholder-blaze-text-muted focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                />
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowEditModal(false)}
                disabled={savingTable}
                className="flex-1 py-2 px-4 border border-blaze-border text-blaze-text-secondary rounded-lg hover:bg-blaze-surface-light disabled:opacity-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveTable}
                disabled={savingTable || !leagueForm.ourTeam || !leagueForm.leagueName}
                className="flex-1 py-2 px-4 bg-blaze-blue text-white font-medium rounded-lg hover:bg-blaze-blue-light disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                {savingTable && <Loader2 className="w-4 h-4 animate-spin" />}
                {editingTable ? 'Save Changes' : 'Create'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Standings Editor Modal */}
      {standingsTable && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={() => !savingStandings && setStandingsTable(null)}
        >
          <div
            className="bg-blaze-surface rounded-xl border border-blaze-border shadow-xl w-full max-w-4xl p-6 max-h-[85vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-lg font-semibold text-blaze-text">Edit Standings</h3>
                <p className="text-sm text-blaze-text-secondary">{standingsTable.leagueName}</p>
              </div>
              <button
                onClick={() => setStandingsTable(null)}
                className="p-1 rounded hover:bg-blaze-surface-light text-blaze-text-muted transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-blaze-surface-light">
                  <tr>
                    <th className="px-2 py-2 text-left text-xs font-medium text-blaze-text-secondary">#</th>
                    <th className="px-2 py-2 text-left text-xs font-medium text-blaze-text-secondary">Team Name</th>
                    <th className="px-2 py-2 text-center text-xs font-medium text-blaze-text-secondary">P</th>
                    <th className="px-2 py-2 text-center text-xs font-medium text-blaze-text-secondary">W</th>
                    <th className="px-2 py-2 text-center text-xs font-medium text-blaze-text-secondary">D</th>
                    <th className="px-2 py-2 text-center text-xs font-medium text-blaze-text-secondary">L</th>
                    <th className="px-2 py-2 text-center text-xs font-medium text-blaze-text-secondary">GF</th>
                    <th className="px-2 py-2 text-center text-xs font-medium text-blaze-text-secondary">GA</th>
                    <th className="px-2 py-2 text-center text-xs font-medium text-blaze-text-secondary">GD</th>
                    <th className="px-2 py-2 text-center text-xs font-medium text-blaze-text-secondary">Pts</th>
                    <th className="px-2 py-2 text-center text-xs font-medium text-blaze-text-secondary">Ours</th>
                    <th className="px-2 py-2 w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-blaze-border">
                  {standingsRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-blaze-surface-light/50">
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          value={row.position}
                          onChange={e => handleStandingChange(idx, 'position', parseInt(e.target.value) || 0)}
                          className="w-10 px-1 py-1 bg-blaze-surface-light border border-blaze-border rounded text-blaze-text text-center text-xs focus:ring-1 focus:ring-blaze-blue focus:border-transparent"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={row.teamName}
                          onChange={e => handleStandingChange(idx, 'teamName', e.target.value)}
                          placeholder="Team name"
                          className="w-full min-w-[120px] px-2 py-1 bg-blaze-surface-light border border-blaze-border rounded text-blaze-text text-xs placeholder-blaze-text-muted focus:ring-1 focus:ring-blaze-blue focus:border-transparent"
                        />
                      </td>
                      {(['played', 'won', 'drawn', 'lost', 'goalsFor', 'goalsAgainst', 'goalDifference', 'points'] as const).map(field => (
                        <td key={field} className="px-2 py-1.5">
                          <input
                            type="number"
                            value={row[field]}
                            onChange={e => handleStandingChange(idx, field, parseInt(e.target.value) || 0)}
                            className="w-12 px-1 py-1 bg-blaze-surface-light border border-blaze-border rounded text-blaze-text text-center text-xs focus:ring-1 focus:ring-blaze-blue focus:border-transparent"
                          />
                        </td>
                      ))}
                      <td className="px-2 py-1.5 text-center">
                        <input
                          type="checkbox"
                          checked={row.isOurTeam}
                          onChange={e => handleStandingChange(idx, 'isOurTeam', e.target.checked)}
                          className="w-4 h-4 rounded border-blaze-border bg-blaze-surface-light text-blaze-blue focus:ring-blaze-blue"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <button
                          onClick={() => removeStandingRow(idx)}
                          className="p-1 rounded hover:bg-red-500/15 text-blaze-text-muted hover:text-red-500 transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button
              onClick={addStandingRow}
              className="mt-3 flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blaze-text-secondary hover:text-blaze-text border border-dashed border-blaze-border rounded-lg hover:border-blaze-text-muted transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Row
            </button>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setStandingsTable(null)}
                disabled={savingStandings}
                className="flex-1 py-2 px-4 border border-blaze-border text-blaze-text-secondary rounded-lg hover:bg-blaze-surface-light disabled:opacity-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveStandings}
                disabled={savingStandings}
                className="flex-1 py-2 px-4 bg-blaze-blue text-white font-medium rounded-lg hover:bg-blaze-blue-light disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                {savingStandings && <Loader2 className="w-4 h-4 animate-spin" />}
                Save Standings
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scrape Modal */}
      {scrapeTable && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={() => !scraping && setScrapeTable(null)}
        >
          <div
            className="bg-blaze-surface rounded-xl border border-blaze-border shadow-xl w-full max-w-md p-6"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-lg font-semibold text-blaze-text">Scrape Standings</h3>
                <p className="text-sm text-blaze-text-secondary">{scrapeTable.leagueName}</p>
              </div>
              <button
                onClick={() => setScrapeTable(null)}
                className="p-1 rounded hover:bg-blaze-surface-light text-blaze-text-muted transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">URL</label>
                <input
                  type="url"
                  value={scrapeUrl}
                  onChange={e => setScrapeUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text placeholder-blaze-text-muted focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Our Team Name (optional)</label>
                <input
                  type="text"
                  value={scrapeOurTeam}
                  onChange={e => setScrapeOurTeam(e.target.value)}
                  placeholder="Team name on the page"
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text placeholder-blaze-text-muted focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Dropdown Selection (optional)</label>
                <input
                  type="text"
                  value={scrapeDropdown}
                  onChange={e => setScrapeDropdown(e.target.value)}
                  placeholder="e.g. Division 1"
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text placeholder-blaze-text-muted focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                />
              </div>

              {scrapeMessage && (
                <div className={`px-3 py-2 rounded-lg text-sm ${
                  scrapeMessage.startsWith('Error')
                    ? 'bg-red-500/15 text-red-400'
                    : 'bg-blaze-green/15 text-blaze-green'
                }`}>
                  {scrapeMessage}
                </div>
              )}
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setScrapeTable(null)}
                disabled={scraping}
                className="flex-1 py-2 px-4 border border-blaze-border text-blaze-text-secondary rounded-lg hover:bg-blaze-surface-light disabled:opacity-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleScrape}
                disabled={scraping || !scrapeUrl}
                className="flex-1 py-2 px-4 bg-blaze-blue text-white font-medium rounded-lg hover:bg-blaze-blue-light disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                {scraping && <Loader2 className="w-4 h-4 animate-spin" />}
                {scraping ? 'Scraping...' : 'Scrape'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={!!deleteTarget}
        onConfirm={handleDeleteTable}
        onCancel={() => setDeleteTarget(null)}
        title="Delete League Table"
        message={`Are you sure you want to delete "${deleteTarget?.leagueName}"? All standings data will be lost.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------

export default function TeamsPage() {
  const [activeTab, setActiveTab] = useState<TabKey>('teams');

  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'teams', label: 'Teams', icon: <Users className="w-4 h-4" /> },
    { key: 'seasons', label: 'Seasons', icon: <Calendar className="w-4 h-4" /> },
    { key: 'league', label: 'League Config', icon: <Trophy className="w-4 h-4" /> },
  ];

  return (
    <AdminPageWrapper title="Teams & Seasons" subtitle="Manage teams, seasons, and league configuration">
      {/* Tab button group */}
      <div className="flex gap-1 bg-blaze-surface-light rounded-lg p-1 w-fit">
        {tabs.map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors ${
              activeTab === tab.key
                ? 'bg-blaze-blue text-white shadow-sm'
                : 'text-blaze-text-secondary hover:text-blaze-text'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {activeTab === 'teams' && <TeamsTab />}
        {activeTab === 'seasons' && <SeasonsTab />}
        {activeTab === 'league' && <LeagueConfigTab />}
      </div>
    </AdminPageWrapper>
  );
}
