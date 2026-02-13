import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { adminAPI, playersAPI, leagueAPI, UserWithAccessCode, Player, Team, LeagueTable, LeagueStandingCreate } from '@/lib/api';
import { useRouter } from 'next/router';
import {
  Users,
  UserCheck,
  UserX,
  RefreshCw,
  Trash2,
  Clock,
  CheckCircle,
  XCircle,
  Copy,
  Check,
  Shield,
  Plus,
  Trophy,
  Globe,
  Edit2,
  X,
} from 'lucide-react';

type TabType = 'pending' | 'all' | 'teams' | 'leagues';

const ALL_TEAMS = ['School Varsity', 'YPL U18', 'First Team'];

export default function AdminPage() {
  const { isAdmin, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabType>('pending');
  const [pendingUsers, setPendingUsers] = useState<UserWithAccessCode[]>([]);
  const [allUsers, setAllUsers] = useState<UserWithAccessCode[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [newTeamName, setNewTeamName] = useState('');

  // League table state
  const [leagueTables, setLeagueTables] = useState<LeagueTable[]>([]);
  const [showLeagueModal, setShowLeagueModal] = useState(false);
  const [showStandingsModal, setShowStandingsModal] = useState(false);
  const [showScrapeModal, setShowScrapeModal] = useState(false);
  const [editingTable, setEditingTable] = useState<LeagueTable | null>(null);
  const [leagueForm, setLeagueForm] = useState({ our_team: '', league_name: '', scrape_url: '' });
  const [standingsForm, setStandingsForm] = useState<LeagueStandingCreate[]>([]);
  const [scrapeUrl, setScrapeUrl] = useState('');
  const [ourTeamName, setOurTeamName] = useState('');
  const [dropdownSelection, setDropdownSelection] = useState('');
  const [scraping, setScraping] = useState(false);

  // Approval modal state
  const [approvalModal, setApprovalModal] = useState<{
    user: UserWithAccessCode | null;
    role: string;
    playerId: string;
  }>({ user: null, role: 'player', playerId: '' });

  useEffect(() => {
    if (!authLoading && !isAdmin) {
      router.push('/');
    }
  }, [authLoading, isAdmin, router]);

  useEffect(() => {
    if (isAdmin) {
      loadData();
    }
  }, [isAdmin]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [pending, all, playerList, teamList, leagueList] = await Promise.all([
        adminAPI.getPendingRegistrations(),
        adminAPI.getUsers(),
        playersAPI.getAll(),
        adminAPI.getTeams().catch(() => []),
        leagueAPI.getTables().catch(() => []),
      ]);
      setPendingUsers(pending);
      setAllUsers(all);
      setPlayers(playerList);
      setTeams(Array.isArray(teamList) ? teamList : []);
      setLeagueTables(Array.isArray(leagueList) ? leagueList : []);
    } catch (error) {
      console.error('Failed to load data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateTeam = async () => {
    if (!newTeamName.trim()) return;
    try {
      const team = await adminAPI.createTeam(newTeamName.trim());
      setTeams(prev => [...prev, team]);
      setNewTeamName('');
    } catch (error) {
      console.error('Failed to create team:', error);
      alert('Failed to create team');
    }
  };

  const handleDeleteTeam = async (teamId: number) => {
    if (!confirm('Are you sure you want to delete this team?')) return;
    try {
      await adminAPI.deleteTeam(teamId);
      setTeams(prev => prev.filter(t => t.id !== teamId));
    } catch (error) {
      console.error('Failed to delete team:', error);
    }
  };

  const handleApprove = async () => {
    if (!approvalModal.user) return;

    try {
      const result = await adminAPI.approveRegistration(approvalModal.user.id, {
        role: approvalModal.role,
        player_id: approvalModal.playerId ? parseInt(approvalModal.playerId) : undefined,
      });

      // Update local state
      setPendingUsers(prev => prev.filter(u => u.id !== approvalModal.user!.id));
      setAllUsers(prev => [...prev.filter(u => u.id !== approvalModal.user!.id), result]);
      setApprovalModal({ user: null, role: 'player', playerId: '' });
    } catch (error) {
      console.error('Failed to approve:', error);
    }
  };

  const handleReject = async (userId: number) => {
    if (!confirm('Are you sure you want to reject this registration?')) return;

    try {
      await adminAPI.rejectRegistration(userId);
      setPendingUsers(prev => prev.filter(u => u.id !== userId));
      loadData();
    } catch (error) {
      console.error('Failed to reject:', error);
    }
  };

  const handleRegenerateCode = async (userId: number) => {
    try {
      const result = await adminAPI.regenerateCode(userId);
      setAllUsers(prev => prev.map(u => (u.id === userId ? result : u)));
    } catch (error) {
      console.error('Failed to regenerate code:', error);
    }
  };

  const handleDelete = async (userId: number) => {
    if (!confirm('Are you sure you want to delete this user? This cannot be undone.')) return;

    try {
      await adminAPI.deleteUser(userId);
      setAllUsers(prev => prev.filter(u => u.id !== userId));
    } catch (error) {
      console.error('Failed to delete:', error);
    }
  };

  const copyToClipboard = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };

  // League table functions
  const openAddLeagueModal = () => {
    setEditingTable(null);
    setLeagueForm({ our_team: ALL_TEAMS[0], league_name: '', scrape_url: '' });
    setShowLeagueModal(true);
  };

  const openEditLeagueModal = (table: LeagueTable) => {
    setEditingTable(table);
    setLeagueForm({ our_team: table.our_team, league_name: table.league_name, scrape_url: table.scrape_url || '' });
    setShowLeagueModal(true);
  };

  const handleSaveLeague = async () => {
    try {
      if (editingTable) {
        await leagueAPI.updateTable(editingTable.id, {
          our_team: leagueForm.our_team,
          league_name: leagueForm.league_name,
          scrape_url: leagueForm.scrape_url
        });
      } else {
        await leagueAPI.createTable({
          our_team: leagueForm.our_team,
          league_name: leagueForm.league_name,
          scrape_url: leagueForm.scrape_url || undefined,
        });
      }
      setShowLeagueModal(false);
      loadData();
    } catch (error: unknown) {
      console.error('Failed to save league:', error);
      const message = error instanceof Error ? error.message : 'Failed to save league';
      alert(message);
    }
  };

  const handleDeleteLeague = async (tableId: number) => {
    if (!confirm('Delete this league table?')) return;
    try {
      await leagueAPI.deleteTable(tableId);
      loadData();
    } catch (error) {
      console.error('Failed to delete league:', error);
    }
  };

  const openStandingsModal = (table: LeagueTable) => {
    setEditingTable(table);
    if (table.standings.length > 0) {
      setStandingsForm(table.standings.map(s => ({
        position: s.position,
        team_name: s.team_name,
        played: s.played,
        won: s.won,
        drawn: s.drawn,
        lost: s.lost,
        goals_for: s.goals_for,
        goals_against: s.goals_against,
        goal_difference: s.goal_difference,
        points: s.points,
        is_our_team: s.is_our_team,
      })));
    } else {
      setStandingsForm(Array.from({ length: 8 }, (_, i) => ({
        position: i + 1,
        team_name: '',
        played: 0, won: 0, drawn: 0, lost: 0,
        goals_for: 0, goals_against: 0, goal_difference: 0, points: 0, is_our_team: 0,
      })));
    }
    setShowStandingsModal(true);
  };

  const updateStandingRow = (index: number, field: string, value: string | number) => {
    const updated = [...standingsForm];
    updated[index] = { ...updated[index], [field]: value };
    if (field === 'goals_for' || field === 'goals_against') {
      updated[index].goal_difference = (updated[index].goals_for || 0) - (updated[index].goals_against || 0);
    }
    setStandingsForm(updated);
  };

  const addStandingRow = () => {
    setStandingsForm([...standingsForm, {
      position: standingsForm.length + 1,
      team_name: '', played: 0, won: 0, drawn: 0, lost: 0,
      goals_for: 0, goals_against: 0, goal_difference: 0, points: 0, is_our_team: 0,
    }]);
  };

  const removeStandingRow = (index: number) => {
    const updated = standingsForm.filter((_, i) => i !== index);
    updated.forEach((row, i) => row.position = i + 1);
    setStandingsForm(updated);
  };

  const handleSaveStandings = async () => {
    if (!editingTable) return;
    const validStandings = standingsForm.filter(s => s.team_name.trim() !== '');
    try {
      await leagueAPI.updateStandings(editingTable.id, validStandings);
      setShowStandingsModal(false);
      loadData();
    } catch (error) {
      console.error('Failed to save standings:', error);
      alert('Failed to save standings');
    }
  };

  const openScrapeModal = (table: LeagueTable) => {
    setEditingTable(table);
    setScrapeUrl(table.scrape_url || '');
    setOurTeamName('');
    setDropdownSelection('');
    setShowScrapeModal(true);
  };

  const handleScrape = async () => {
    if (!editingTable || !scrapeUrl) return;
    setScraping(true);
    try {
      await leagueAPI.scrapeStandings(editingTable.id, scrapeUrl, ourTeamName, dropdownSelection || undefined);
      setShowScrapeModal(false);
      loadData();
    } catch (error: unknown) {
      console.error('Failed to scrape:', error);
      const message = error instanceof Error ? error.message : 'Failed to scrape standings';
      alert(message);
    } finally {
      setScraping(false);
    }
  };

  if (authLoading || !isAdmin) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blaze-blue"></div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-blaze-text">User Management</h1>
        <p className="text-blaze-text-secondary">Manage registrations and user accounts</p>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-blaze-border mb-6">
        <button
          onClick={() => setActiveTab('pending')}
          className={`flex items-center gap-2 px-4 py-3 font-medium border-b-2 transition-colors ${
            activeTab === 'pending'
              ? 'border-blaze-blue text-blaze-green'
              : 'border-transparent text-blaze-text-secondary hover:text-blaze-text-secondary'
          }`}
        >
          <Clock className="w-5 h-5" />
          Pending
          {pendingUsers.length > 0 && (
            <span className="bg-yellow-500/20 text-yellow-400 px-2 py-0.5 rounded-full text-xs">
              {pendingUsers.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('all')}
          className={`flex items-center gap-2 px-4 py-3 font-medium border-b-2 transition-colors ${
            activeTab === 'all'
              ? 'border-blaze-blue text-blaze-green'
              : 'border-transparent text-blaze-text-secondary hover:text-blaze-text-secondary'
          }`}
        >
          <Users className="w-5 h-5" />
          All Users
        </button>
        <button
          onClick={() => setActiveTab('teams')}
          className={`flex items-center gap-2 px-4 py-3 font-medium border-b-2 transition-colors ${
            activeTab === 'teams'
              ? 'border-blaze-blue text-blaze-green'
              : 'border-transparent text-blaze-text-secondary hover:text-blaze-text-secondary'
          }`}
        >
          <Shield className="w-5 h-5" />
          Teams
        </button>
        <button
          onClick={() => setActiveTab('leagues')}
          className={`flex items-center gap-2 px-4 py-3 font-medium border-b-2 transition-colors ${
            activeTab === 'leagues'
              ? 'border-blaze-blue text-blaze-green'
              : 'border-transparent text-blaze-text-secondary hover:text-blaze-text-secondary'
          }`}
        >
          <Trophy className="w-5 h-5" />
          League Tables
        </button>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blaze-blue"></div>
        </div>
      )}

      {!isLoading && activeTab === 'pending' && (
        <div className="bg-blaze-surface rounded-lg shadow overflow-hidden">
          {pendingUsers.length === 0 ? (
            <div className="text-center py-12 text-blaze-text-secondary">
              <UserCheck className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>No pending registrations</p>
            </div>
          ) : (
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-blaze-surface-light">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase">
                    Name
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase">
                    Email
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase">
                    Team
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase">
                    Registered
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-blaze-text-secondary uppercase">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-blaze-surface divide-y divide-gray-200">
                {pendingUsers.map((user) => (
                  <tr key={user.id}>
                    <td className="px-6 py-4 whitespace-nowrap font-medium text-blaze-text">
                      {user.name}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-blaze-text-secondary">{user.email}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-blaze-text-secondary">
                      {user.team || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-blaze-text-secondary">
                      {formatDate(user.created_at)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right">
                      <button
                        onClick={() =>
                          setApprovalModal({ user, role: 'player', playerId: '' })
                        }
                        className="inline-flex items-center gap-1 text-blaze-green hover:text-green-700 mr-4"
                      >
                        <UserCheck className="w-4 h-4" />
                        Approve
                      </button>
                      <button
                        onClick={() => handleReject(user.id)}
                        className="inline-flex items-center gap-1 text-red-600 hover:text-red-700"
                      >
                        <UserX className="w-4 h-4" />
                        Reject
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {!isLoading && activeTab === 'all' && (
        <div className="bg-blaze-surface rounded-lg shadow overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-blaze-surface-light">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase">
                  Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase">
                  Role
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase">
                  Access Code
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase">
                  Last Login
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-blaze-text-secondary uppercase">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-blaze-surface divide-y divide-gray-200">
              {allUsers.map((user) => (
                <tr key={user.id}>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div>
                      <div className="font-medium text-blaze-text">{user.name}</div>
                      <div className="text-sm text-blaze-text-secondary">{user.email}</div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span
                      className={`px-2 py-1 text-xs font-medium rounded-full ${
                        user.role === 'admin'
                          ? 'bg-purple-500/20 text-purple-400'
                          : user.role === 'coach'
                          ? 'bg-blaze-blue/20 text-blaze-blue'
                          : 'bg-blaze-surface-light text-blaze-text-secondary'
                      }`}
                    >
                      {user.role}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {user.status === 'approved' ? (
                      <span className="flex items-center gap-1 text-blaze-green">
                        <CheckCircle className="w-4 h-4" />
                        Approved
                      </span>
                    ) : user.status === 'rejected' ? (
                      <span className="flex items-center gap-1 text-red-600">
                        <XCircle className="w-4 h-4" />
                        Rejected
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-yellow-600">
                        <Clock className="w-4 h-4" />
                        Pending
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {user.access_code ? (
                      <button
                        onClick={() => copyToClipboard(user.access_code!)}
                        className="flex items-center gap-2 font-mono text-sm bg-blaze-surface-light px-3 py-1 rounded hover:bg-blaze-surface transition-colors"
                      >
                        {user.access_code}
                        {copiedCode === user.access_code ? (
                          <Check className="w-4 h-4 text-blaze-green" />
                        ) : (
                          <Copy className="w-4 h-4 text-blaze-text-muted" />
                        )}
                      </button>
                    ) : (
                      <span className="text-blaze-text-muted">-</span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-blaze-text-secondary">
                    {user.last_login ? formatDate(user.last_login) : 'Never'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right">
                    {user.status === 'approved' && (
                      <button
                        onClick={() => handleRegenerateCode(user.id)}
                        className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 mr-3"
                        title="Regenerate access code"
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => handleDelete(user.id)}
                      className="inline-flex items-center gap-1 text-red-600 hover:text-red-700"
                      title="Delete user"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!isLoading && activeTab === 'teams' && (
        <div className="space-y-6">
          {/* Create Team */}
          <div className="bg-blaze-surface rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold text-blaze-text mb-4">Create New Team</h3>
            <div className="flex gap-3">
              <input
                type="text"
                value={newTeamName}
                onChange={(e) => setNewTeamName(e.target.value)}
                placeholder="Team name (e.g., School Varsity)"
                className="flex-1 px-4 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue focus:border-green-500"
              />
              <button
                onClick={handleCreateTeam}
                disabled={!newTeamName.trim()}
                className="flex items-center gap-2 px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light disabled:bg-blaze-surface-light disabled:text-blaze-text-muted disabled:cursor-not-allowed transition-colors"
              >
                <Plus className="w-5 h-5" />
                Create Team
              </button>
            </div>
          </div>

          {/* Teams List */}
          <div className="bg-blaze-surface rounded-lg shadow overflow-hidden">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-blaze-surface-light">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase">
                    Team Name
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase">
                    Team Code
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase">
                    Created
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-blaze-text-secondary uppercase">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-blaze-surface divide-y divide-gray-200">
                {teams.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-12 text-center text-blaze-text-secondary">
                      <Shield className="w-12 h-12 mx-auto mb-4 opacity-50" />
                      <p>No teams created yet</p>
                    </td>
                  </tr>
                ) : (
                  teams.map((team) => (
                    <tr key={team.id}>
                      <td className="px-6 py-4 whitespace-nowrap font-medium text-blaze-text">
                        {team.name}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <button
                          onClick={() => copyToClipboard(team.team_code)}
                          className="flex items-center gap-2 font-mono text-sm bg-blaze-surface-light px-3 py-1 rounded hover:bg-blaze-surface transition-colors"
                        >
                          {team.team_code}
                          {copiedCode === team.team_code ? (
                            <Check className="w-4 h-4 text-blaze-green" />
                          ) : (
                            <Copy className="w-4 h-4 text-blaze-text-muted" />
                          )}
                        </button>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-blaze-text-secondary">
                        {formatDate(team.created_at)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right">
                        <button
                          onClick={() => handleDeleteTeam(team.id)}
                          className="inline-flex items-center gap-1 text-red-600 hover:text-red-700"
                          title="Delete team"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="bg-blaze-blue/10 rounded-lg p-4 border border-blaze-blue/30">
            <h4 className="font-medium text-blaze-blue mb-2">How Team Codes Work</h4>
            <ul className="text-sm text-blaze-blue/80 space-y-1">
              <li>• Share the team code with players who need to join this team</li>
              <li>• Players enter the team code during registration</li>
              <li>• When approved, players are automatically added to the team</li>
              <li>• Players can join multiple teams using different codes</li>
            </ul>
          </div>
        </div>
      )}

      {/* League Tables Tab */}
      {!isLoading && activeTab === 'leagues' && (
        <div className="space-y-6">
          {/* Add League Button */}
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-lg font-semibold text-blaze-text">League Tables</h3>
              <p className="text-sm text-blaze-text-secondary">Manage league standings for each team</p>
            </div>
            <button
              onClick={openAddLeagueModal}
              className="flex items-center gap-2 px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light transition-colors"
            >
              <Plus className="w-5 h-5" />
              Add League Table
            </button>
          </div>

          {/* League Tables by Team */}
          {ALL_TEAMS.map(team => {
            const teamTables = leagueTables.filter(t => t.our_team === team);
            return (
              <div key={team} className="bg-blaze-surface rounded-lg shadow overflow-hidden">
                <div className="px-6 py-4 bg-blaze-surface-light border-b border-blaze-border">
                  <h4 className="font-semibold text-blaze-text">{team}</h4>
                  <p className="text-xs text-blaze-text-muted">{teamTables.length} league table(s)</p>
                </div>

                {teamTables.length === 0 ? (
                  <div className="p-6 text-center text-blaze-text-secondary">
                    <Trophy className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    <p>No league tables for this team</p>
                  </div>
                ) : (
                  <div className="divide-y divide-blaze-border">
                    {teamTables.map(table => (
                      <div key={table.id} className="p-4">
                        <div className="flex items-center justify-between mb-3">
                          <div>
                            <h5 className="font-medium text-blaze-text">{table.league_name}</h5>
                            <p className="text-xs text-blaze-text-muted">
                              Updated: {formatDate(table.updated_at)}
                              {table.scrape_url && <span className="ml-2">• Has scrape URL</span>}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => openScrapeModal(table)}
                              className="p-2 text-blaze-text-muted hover:text-blaze-blue transition-colors"
                              title="Scrape from URL"
                            >
                              <Globe className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => openStandingsModal(table)}
                              className="p-2 text-blaze-text-muted hover:text-blaze-green transition-colors"
                              title="Edit standings"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => openEditLeagueModal(table)}
                              className="p-2 text-blaze-text-muted hover:text-blaze-blue transition-colors"
                              title="Edit league info"
                            >
                              <RefreshCw className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteLeague(table.id)}
                              className="p-2 text-blaze-text-muted hover:text-red-500 transition-colors"
                              title="Delete league"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Standings Preview */}
                        {table.standings.length > 0 ? (
                          <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                              <thead className="bg-blaze-surface-light">
                                <tr>
                                  <th className="px-2 py-1 text-left text-xs">#</th>
                                  <th className="px-2 py-1 text-left text-xs">Team</th>
                                  <th className="px-2 py-1 text-center text-xs">P</th>
                                  <th className="px-2 py-1 text-center text-xs">W</th>
                                  <th className="px-2 py-1 text-center text-xs">D</th>
                                  <th className="px-2 py-1 text-center text-xs">L</th>
                                  <th className="px-2 py-1 text-center text-xs">GD</th>
                                  <th className="px-2 py-1 text-center text-xs font-bold">Pts</th>
                                </tr>
                              </thead>
                              <tbody>
                                {table.standings.sort((a, b) => a.position - b.position).map(s => (
                                  <tr key={s.id} className={s.is_our_team ? 'bg-blaze-green/10' : ''}>
                                    <td className="px-2 py-1">{s.position}</td>
                                    <td className="px-2 py-1">
                                      {s.team_name}
                                      {s.is_our_team === 1 && <span className="text-blaze-green ml-1">(Us)</span>}
                                    </td>
                                    <td className="px-2 py-1 text-center">{s.played}</td>
                                    <td className="px-2 py-1 text-center">{s.won}</td>
                                    <td className="px-2 py-1 text-center">{s.drawn}</td>
                                    <td className="px-2 py-1 text-center">{s.lost}</td>
                                    <td className="px-2 py-1 text-center">{s.goal_difference}</td>
                                    <td className="px-2 py-1 text-center font-bold">{s.points}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <p className="text-sm text-blaze-text-muted italic">No standings added yet</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          <div className="bg-yellow-500/10 rounded-lg p-4 border border-yellow-500/30">
            <h4 className="font-medium text-yellow-400 mb-2">About League Tables</h4>
            <ul className="text-sm text-yellow-300/80 space-y-1">
              <li>• League tables are displayed on the coach and player dashboards</li>
              <li>• You can manually enter standings or scrape from a website URL</li>
              <li>• Web scraping works best with simple HTML tables</li>
              <li>• Not all teams may have league tables - only add when relevant</li>
            </ul>
          </div>
        </div>
      )}

      {/* Approval Modal */}
      {approvalModal.user && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-blaze-surface rounded-lg shadow-xl w-full max-w-md p-6">
            <h2 className="text-xl font-bold text-blaze-text mb-4">Approve Registration</h2>
            <p className="text-blaze-text-secondary mb-4">
              Approving <strong>{approvalModal.user.name}</strong>
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Role</label>
                <select
                  value={approvalModal.role}
                  onChange={(e) =>
                    setApprovalModal((prev) => ({ ...prev, role: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue focus:border-green-500"
                >
                  <option value="player">Player</option>
                  <option value="coach">Coach</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              {approvalModal.role === 'player' && (
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
                    Link to Player Profile (Optional)
                  </label>
                  <select
                    value={approvalModal.playerId}
                    onChange={(e) =>
                      setApprovalModal((prev) => ({ ...prev, playerId: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue focus:border-green-500"
                  >
                    <option value="">No player profile</option>
                    {players.map((player) => (
                      <option key={player.id} value={player.id}>
                        {player.name} {player.number ? `(#${player.number})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setApprovalModal({ user: null, role: 'player', playerId: '' })}
                className="flex-1 py-2 px-4 border border-blaze-border text-blaze-text-secondary rounded-lg hover:bg-blaze-surface-light transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleApprove}
                className="flex-1 py-2 px-4 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light transition-colors"
              >
                Approve
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit League Modal */}
      {showLeagueModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-blaze-surface rounded-lg shadow-xl w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-blaze-text">
                {editingTable ? 'Edit League Table' : 'Add League Table'}
              </h2>
              <button
                onClick={() => setShowLeagueModal(false)}
                className="p-1 text-blaze-text-muted hover:text-blaze-text transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Team</label>
                <select
                  value={leagueForm.our_team}
                  onChange={(e) => setLeagueForm(prev => ({ ...prev, our_team: e.target.value }))}
                  className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue bg-blaze-surface-light text-blaze-text"
                >
                  {ALL_TEAMS.map(team => (
                    <option key={team} value={team}>{team}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">League Name</label>
                <input
                  type="text"
                  value={leagueForm.league_name}
                  onChange={(e) => setLeagueForm(prev => ({ ...prev, league_name: e.target.value }))}
                  placeholder="e.g., Premier Youth League Division 1"
                  className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue bg-blaze-surface-light text-blaze-text"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
                  Scrape URL (Optional)
                </label>
                <input
                  type="url"
                  value={leagueForm.scrape_url}
                  onChange={(e) => setLeagueForm(prev => ({ ...prev, scrape_url: e.target.value }))}
                  placeholder="https://example.com/league-table"
                  className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue bg-blaze-surface-light text-blaze-text"
                />
                <p className="text-xs text-blaze-text-muted mt-1">URL to scrape standings from (can be added later)</p>
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowLeagueModal(false)}
                className="flex-1 py-2 px-4 border border-blaze-border text-blaze-text-secondary rounded-lg hover:bg-blaze-surface-light transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveLeague}
                disabled={!leagueForm.league_name.trim()}
                className="flex-1 py-2 px-4 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light disabled:bg-blaze-surface-light disabled:text-blaze-text-muted transition-colors"
              >
                {editingTable ? 'Save Changes' : 'Add League'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Standings Modal */}
      {showStandingsModal && editingTable && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-blaze-surface rounded-lg shadow-xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="flex justify-between items-center p-6 border-b border-blaze-border">
              <div>
                <h2 className="text-xl font-bold text-blaze-text">Edit Standings</h2>
                <p className="text-sm text-blaze-text-secondary">{editingTable.league_name}</p>
              </div>
              <button
                onClick={() => setShowStandingsModal(false)}
                className="p-1 text-blaze-text-muted hover:text-blaze-text transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-blaze-surface-light sticky top-0">
                    <tr>
                      <th className="px-2 py-2 text-left text-xs">#</th>
                      <th className="px-2 py-2 text-left text-xs min-w-[150px]">Team Name</th>
                      <th className="px-2 py-2 text-center text-xs">P</th>
                      <th className="px-2 py-2 text-center text-xs">W</th>
                      <th className="px-2 py-2 text-center text-xs">D</th>
                      <th className="px-2 py-2 text-center text-xs">L</th>
                      <th className="px-2 py-2 text-center text-xs">GF</th>
                      <th className="px-2 py-2 text-center text-xs">GA</th>
                      <th className="px-2 py-2 text-center text-xs">GD</th>
                      <th className="px-2 py-2 text-center text-xs">Pts</th>
                      <th className="px-2 py-2 text-center text-xs">Us?</th>
                      <th className="px-2 py-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {standingsForm.map((row, index) => (
                      <tr key={index} className={row.is_our_team ? 'bg-blaze-green/10' : ''}>
                        <td className="px-2 py-1 text-blaze-text-muted">{row.position}</td>
                        <td className="px-2 py-1">
                          <input
                            type="text"
                            value={row.team_name}
                            onChange={(e) => updateStandingRow(index, 'team_name', e.target.value)}
                            className="w-full px-2 py-1 border border-blaze-border rounded text-sm"
                            placeholder="Team name"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            value={row.played}
                            onChange={(e) => updateStandingRow(index, 'played', parseInt(e.target.value) || 0)}
                            className="w-12 px-1 py-1 border border-blaze-border rounded text-sm text-center"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            value={row.won}
                            onChange={(e) => updateStandingRow(index, 'won', parseInt(e.target.value) || 0)}
                            className="w-12 px-1 py-1 border border-blaze-border rounded text-sm text-center"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            value={row.drawn}
                            onChange={(e) => updateStandingRow(index, 'drawn', parseInt(e.target.value) || 0)}
                            className="w-12 px-1 py-1 border border-blaze-border rounded text-sm text-center"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            value={row.lost}
                            onChange={(e) => updateStandingRow(index, 'lost', parseInt(e.target.value) || 0)}
                            className="w-12 px-1 py-1 border border-blaze-border rounded text-sm text-center"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            value={row.goals_for}
                            onChange={(e) => updateStandingRow(index, 'goals_for', parseInt(e.target.value) || 0)}
                            className="w-12 px-1 py-1 border border-blaze-border rounded text-sm text-center"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            value={row.goals_against}
                            onChange={(e) => updateStandingRow(index, 'goals_against', parseInt(e.target.value) || 0)}
                            className="w-12 px-1 py-1 border border-blaze-border rounded text-sm text-center"
                          />
                        </td>
                        <td className="px-2 py-1 text-center text-blaze-text-muted">{row.goal_difference}</td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            value={row.points}
                            onChange={(e) => updateStandingRow(index, 'points', parseInt(e.target.value) || 0)}
                            className="w-12 px-1 py-1 border border-blaze-border rounded text-sm text-center font-bold"
                          />
                        </td>
                        <td className="px-2 py-1 text-center">
                          <input
                            type="checkbox"
                            checked={row.is_our_team === 1}
                            onChange={(e) => updateStandingRow(index, 'is_our_team', e.target.checked ? 1 : 0)}
                            className="w-4 h-4 accent-blaze-green"
                          />
                        </td>
                        <td className="px-2 py-1">
                          <button
                            onClick={() => removeStandingRow(index)}
                            className="p-1 text-red-500 hover:text-red-600"
                            title="Remove row"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <button
                onClick={addStandingRow}
                className="mt-4 flex items-center gap-2 px-3 py-2 text-sm text-blaze-blue hover:bg-blaze-blue/10 rounded-lg transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add Row
              </button>
            </div>

            <div className="flex gap-3 p-6 border-t border-blaze-border">
              <button
                onClick={() => setShowStandingsModal(false)}
                className="flex-1 py-2 px-4 border border-blaze-border text-blaze-text-secondary rounded-lg hover:bg-blaze-surface-light transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveStandings}
                className="flex-1 py-2 px-4 bg-blaze-green text-white rounded-lg hover:bg-green-600 transition-colors"
              >
                Save Standings
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scrape Modal */}
      {showScrapeModal && editingTable && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-blaze-surface rounded-lg shadow-xl w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-blaze-text">Scrape Standings</h2>
              <button
                onClick={() => setShowScrapeModal(false)}
                className="p-1 text-blaze-text-muted hover:text-blaze-text transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-blaze-text-secondary mb-4">
              Import standings from a website for <strong>{editingTable.league_name}</strong>
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
                  Page URL
                </label>
                <input
                  type="url"
                  value={scrapeUrl}
                  onChange={(e) => setScrapeUrl(e.target.value)}
                  placeholder="https://example.com/league-table"
                  className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue bg-blaze-surface-light text-blaze-text"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
                  Our Team Name (for highlighting)
                </label>
                <input
                  type="text"
                  value={ourTeamName}
                  onChange={(e) => setOurTeamName(e.target.value)}
                  placeholder="e.g., City FC U16"
                  className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue bg-blaze-surface-light text-blaze-text"
                />
                <p className="text-xs text-blaze-text-muted mt-1">Enter the team name as it appears in the table</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
                  Dropdown Selection (optional)
                </label>
                <input
                  type="text"
                  value={dropdownSelection}
                  onChange={(e) => setDropdownSelection(e.target.value)}
                  placeholder="e.g., U18 or Premier League"
                  className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue bg-blaze-surface-light text-blaze-text"
                />
                <p className="text-xs text-blaze-text-muted mt-1">If the page has a dropdown menu, enter text to match (e.g., &quot;U18&quot; to select the U18 league)</p>
              </div>

              <div className="bg-yellow-500/10 rounded-lg p-3 border border-yellow-500/30">
                <p className="text-xs text-yellow-300">
                  <strong>Note:</strong> Scraping works best with simple HTML tables. Results may vary depending on the website structure. You can always edit standings manually after scraping.
                </p>
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowScrapeModal(false)}
                className="flex-1 py-2 px-4 border border-blaze-border text-blaze-text-secondary rounded-lg hover:bg-blaze-surface-light transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleScrape}
                disabled={!scrapeUrl.trim() || scraping}
                className="flex-1 py-2 px-4 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light disabled:bg-blaze-surface-light disabled:text-blaze-text-muted transition-colors flex items-center justify-center gap-2"
              >
                {scraping ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Scraping...
                  </>
                ) : (
                  <>
                    <Globe className="w-4 h-4" />
                    Scrape Now
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
