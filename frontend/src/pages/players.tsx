import { useEffect, useState } from 'react';
import { Plus, Edit2, Trash2, User, ChevronDown, X, Users } from 'lucide-react';
import { playersAPI, matchesAPI, Player, PlayerCreate } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionsContext';

// Detailed position options
const POSITIONS = [
  { value: 'GK', label: 'Goalkeeper', category: 'Goalkeeper' },
  { value: 'CB', label: 'Center Back', category: 'Defender' },
  { value: 'LB', label: 'Left Back', category: 'Defender' },
  { value: 'RB', label: 'Right Back', category: 'Defender' },
  { value: 'LWB', label: 'Left Wing Back', category: 'Defender' },
  { value: 'RWB', label: 'Right Wing Back', category: 'Defender' },
  { value: 'CDM', label: 'Defensive Midfielder', category: 'Midfielder' },
  { value: 'CM', label: 'Central Midfielder', category: 'Midfielder' },
  { value: 'CAM', label: 'Attacking Midfielder', category: 'Midfielder' },
  { value: 'LM', label: 'Left Midfielder', category: 'Midfielder' },
  { value: 'RM', label: 'Right Midfielder', category: 'Midfielder' },
  { value: 'LW', label: 'Left Winger', category: 'Forward' },
  { value: 'RW', label: 'Right Winger', category: 'Forward' },
  { value: 'CF', label: 'Center Forward', category: 'Forward' },
  { value: 'ST', label: 'Striker', category: 'Forward' },
];

const POSITION_CATEGORIES = ['Goalkeeper', 'Defender', 'Midfielder', 'Forward'];

export default function PlayersPage() {
  const { hasCapability } = usePermissions();
  const canManagePlayers = hasCapability('managePlayers');

  const [players, setPlayers] = useState<Player[]>([]);
  const [teams, setTeams] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);
  const [filterTeam, setFilterTeam] = useState<string>('');
  const [formData, setFormData] = useState<PlayerCreate>({
    name: '',
    number: undefined,
    position: '',
    alternativePositions: '',
    team: '',
  });
  const [showAltPositions, setShowAltPositions] = useState(false);
  const [selectedAltPositions, setSelectedAltPositions] = useState<string[]>([]);

  // Build team list from matches + player records on mount
  useEffect(() => {
    async function fetchTeams() {
      try {
        const [allPlayers, matches] = await Promise.all([
          playersAPI.getAll(),
          matchesAPI.getAll(),
        ]);
        const teamSet = new Set<string>();
        matches.forEach(m => { if (m.team) teamSet.add(m.team); });
        allPlayers.forEach(p => { if (p.team) teamSet.add(p.team); });
        setTeams(Array.from(teamSet).sort());
      } catch (error) {
        console.error('Failed to fetch teams:', error);
      }
    }
    fetchTeams();
  }, []);

  useEffect(() => {
    fetchPlayers();
  }, [filterTeam]);

  async function fetchPlayers() {
    try {
      setLoading(true);
      const data = await playersAPI.getAll(filterTeam || undefined);
      setPlayers(data);
    } catch (error) {
      console.error('Failed to fetch players:', error);
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const dataToSend = {
        ...formData,
        alternativePositions: selectedAltPositions.length > 0
          ? selectedAltPositions.join(',')
          : undefined,
      };
      if (editingPlayer) {
        await playersAPI.update(editingPlayer.id, dataToSend);
      } else {
        await playersAPI.create(dataToSend);
      }
      setShowModal(false);
      setEditingPlayer(null);
      setFormData({ name: '', number: undefined, position: '', alternativePositions: '', team: '' });
      setSelectedAltPositions([]);
      setShowAltPositions(false);
      fetchPlayers();
    } catch (error) {
      console.error('Failed to save player:', error);
      const message = error instanceof Error ? error.message : 'Failed to save player';
      alert(message);
    }
  }

  function toggleAltPosition(pos: string) {
    if (selectedAltPositions.includes(pos)) {
      setSelectedAltPositions(selectedAltPositions.filter(p => p !== pos));
    } else {
      setSelectedAltPositions([...selectedAltPositions, pos]);
    }
  }

  function getPositionLabel(value: string): string {
    const pos = POSITIONS.find(p => p.value === value);
    return pos ? pos.label : value;
  }

  async function handleDelete(id: string) {
    if (!confirm('Are you sure you want to delete this player?')) return;
    try {
      await playersAPI.delete(id);
      fetchPlayers();
    } catch (error) {
      console.error('Failed to delete player:', error);
      alert('Failed to delete player');
    }
  }

  function openEditModal(player: Player) {
    setEditingPlayer(player);
    setFormData({
      name: player.name,
      number: player.number ?? undefined,
      position: player.position ?? '',
      alternativePositions: player.alternativePositions ?? '',
      team: player.team ?? '',
    });
    setSelectedAltPositions(
      player.alternativePositions
        ? player.alternativePositions.split(',').filter(p => p.trim())
        : []
    );
    setShowAltPositions(!!player.alternativePositions);
    setShowModal(true);
  }

  function openAddModal() {
    setEditingPlayer(null);
    setFormData({ name: '', number: undefined, position: '', alternativePositions: '', team: '' });
    setSelectedAltPositions([]);
    setShowAltPositions(false);
    setShowModal(true);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blaze-blue"></div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold text-blaze-text">Players</h1>
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-2">
            <Users className="w-5 h-5 text-blaze-text-muted" />
            <select
              value={filterTeam}
              onChange={(e) => setFilterTeam(e.target.value)}
              className="px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
            >
              <option value="">All Teams</option>
              {teams.map((team) => (
                <option key={team} value={team}>{team}</option>
              ))}
            </select>
          </div>
          {canManagePlayers && (
            <button
              onClick={openAddModal}
              className="flex items-center px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light hover:shadow-glow-blue transition-all"
            >
              <Plus className="w-5 h-5 mr-2" />
              Add Player
            </button>
          )}
        </div>
      </div>

      {players.length === 0 ? (
        <div className="bg-blaze-surface rounded-xl border border-blaze-border p-12 text-center">
          <User className="w-16 h-16 mx-auto text-blaze-text-muted mb-4" />
          <h3 className="text-lg font-medium text-blaze-text mb-2">No players yet</h3>
          {canManagePlayers ? (
            <>
              <p className="text-blaze-text-secondary mb-4">Get started by adding your first player</p>
              <button
                onClick={openAddModal}
                className="px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light hover:shadow-glow-blue transition-all"
              >
                Add Player
              </button>
            </>
          ) : (
            <p className="text-blaze-text-secondary">No players have been added to the team yet.</p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {players.map((player) => (
            <div key={player.id} className="bg-blaze-surface rounded-xl border border-blaze-border p-6 hover:border-blaze-blue/30 transition-all">
              <div className="flex items-start justify-between">
                <div className="flex items-center">
                  <div className="w-12 h-12 bg-gradient-to-br from-blaze-blue to-blaze-green rounded-full flex items-center justify-center">
                    <span className="text-blaze-bg font-bold text-lg">
                      {player.number || '?'}
                    </span>
                  </div>
                  <div className="ml-4">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-blaze-text">{player.name}</h3>
                      {player.team && (
                        <span className="px-2 py-0.5 bg-blaze-blue/20 text-blaze-blue text-xs font-medium rounded-full">
                          {player.team}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {player.position && (
                        <span className="px-2 py-0.5 bg-blaze-green/20 text-blaze-green text-xs font-medium rounded-full">
                          {getPositionLabel(player.position)}
                        </span>
                      )}
                      {player.alternativePositions && player.alternativePositions.split(',').map(pos => (
                        <span
                          key={pos}
                          className="px-2 py-0.5 bg-blaze-surface-light text-blaze-text-secondary text-xs rounded-full"
                        >
                          {getPositionLabel(pos.trim())}
                        </span>
                      ))}
                      {!player.position && !player.alternativePositions && (
                        <span className="text-sm text-blaze-text-muted">No position</span>
                      )}
                    </div>
                  </div>
                </div>
                {canManagePlayers && (
                  <div className="flex space-x-2">
                    <button
                      onClick={() => openEditModal(player)}
                      className="p-2 text-blaze-text-muted hover:text-blaze-blue transition-colors"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(player.id)}
                      className="p-2 text-blaze-text-muted hover:text-red-400 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-blaze-surface rounded-xl border border-blaze-border p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-blaze-text">
                {editingPlayer ? 'Edit Player' : 'Add Player'}
              </h2>
              <button onClick={() => setShowModal(false)} className="text-blaze-text-muted hover:text-blaze-text">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
                    Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
                    Jersey Number
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="99"
                    value={formData.number || ''}
                    onChange={(e) => setFormData({ ...formData, number: e.target.value ? Number(e.target.value) : undefined })}
                    className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
                    Primary Position
                  </label>
                  <select
                    value={formData.position}
                    onChange={(e) => setFormData({ ...formData, position: e.target.value })}
                    className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                  >
                    <option value="">Select position</option>
                    {POSITION_CATEGORIES.map((category) => (
                      <optgroup key={category} label={category}>
                        {POSITIONS.filter(p => p.category === category).map((pos) => (
                          <option key={pos.value} value={pos.value}>{pos.label} ({pos.value})</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-sm font-medium text-blaze-text-secondary">
                      Alternative Positions
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowAltPositions(!showAltPositions)}
                      className="text-xs text-blaze-blue hover:text-blaze-blue-light flex items-center"
                    >
                      {showAltPositions ? 'Hide' : 'Add alternatives'}
                      <ChevronDown className={`w-3 h-3 ml-1 transition-transform ${showAltPositions ? 'rotate-180' : ''}`} />
                    </button>
                  </div>

                  {selectedAltPositions.length > 0 && !showAltPositions && (
                    <div className="flex flex-wrap gap-1 mb-2">
                      {selectedAltPositions.map(pos => (
                        <span
                          key={pos}
                          className="px-2 py-1 bg-blaze-surface-light text-blaze-text-secondary text-xs rounded-full flex items-center"
                        >
                          {getPositionLabel(pos)}
                          <button
                            type="button"
                            onClick={() => toggleAltPosition(pos)}
                            className="ml-1 text-blaze-text-muted hover:text-red-400"
                          >
                            &times;
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {showAltPositions && (
                    <div className="border border-blaze-border rounded-lg p-3 max-h-48 overflow-y-auto bg-blaze-surface-light">
                      {POSITION_CATEGORIES.map((category) => (
                        <div key={category} className="mb-3 last:mb-0">
                          <p className="text-xs font-medium text-blaze-text-muted mb-1">{category}</p>
                          <div className="flex flex-wrap gap-1">
                            {POSITIONS.filter(p => p.category === category && p.value !== formData.position).map((pos) => (
                              <button
                                key={pos.value}
                                type="button"
                                onClick={() => toggleAltPosition(pos.value)}
                                className={`px-2 py-1 text-xs rounded-full transition-colors ${
                                  selectedAltPositions.includes(pos.value)
                                    ? 'bg-blaze-blue/20 text-blaze-blue border border-blaze-blue/50'
                                    : 'bg-blaze-surface text-blaze-text-secondary border border-blaze-border hover:border-blaze-blue/50'
                                }`}
                              >
                                {pos.value}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                      <p className="text-xs text-blaze-text-muted mt-2">
                        Click positions to add/remove as alternatives
                      </p>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
                    Team
                  </label>
                  <select
                    value={formData.team || ''}
                    onChange={(e) => setFormData({ ...formData, team: e.target.value || undefined })}
                    className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                  >
                    <option value="">Select team</option>
                    {teams.map((team) => (
                      <option key={team} value={team}>{team}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end space-x-3 mt-6">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-blaze-text-secondary hover:text-blaze-text transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light hover:shadow-glow-blue transition-all"
                >
                  {editingPlayer ? 'Save Changes' : 'Add Player'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
