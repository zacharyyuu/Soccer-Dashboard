import { useEffect, useState } from 'react';
import { Plus, BarChart3 } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { statsAPI, playersAPI, matchesAPI, PlayerStats, Player, Match, PlayerStatsCreate } from '@/lib/api';

export default function StatsPage() {
  const [stats, setStats] = useState<PlayerStats[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState<number | null>(null);
  const [selectedMatch, setSelectedMatch] = useState<number | null>(null);
  const [formData, setFormData] = useState<Partial<PlayerStatsCreate>>({
    minutes_played: 0,
    goals: 0,
    assists: 0,
    shots: 0,
    shots_on_target: 0,
    passes_completed: 0,
    passes_attempted: 0,
    tackles: 0,
    tackles_won: 0,
    distance_covered: 0,
    sprints: 0,
  });

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    try {
      const [statsData, playersData, matchesData] = await Promise.all([
        statsAPI.getAll(),
        playersAPI.getAll(),
        matchesAPI.getAll(),
      ]);
      setStats(statsData);
      setPlayers(playersData);
      setMatches(matchesData);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPlayer || !selectedMatch) {
      alert('Please select a player and match');
      return;
    }
    try {
      await statsAPI.create({
        player_id: selectedPlayer,
        match_id: selectedMatch,
        ...formData,
      } as PlayerStatsCreate);
      setShowModal(false);
      resetForm();
      fetchData();
    } catch (error: unknown) {
      console.error('Failed to save stats:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to save stats';
      alert(errorMessage);
    }
  }

  function resetForm() {
    setSelectedPlayer(null);
    setSelectedMatch(null);
    setFormData({
      minutes_played: 0,
      goals: 0,
      assists: 0,
      shots: 0,
      shots_on_target: 0,
      passes_completed: 0,
      passes_attempted: 0,
      tackles: 0,
      tackles_won: 0,
      distance_covered: 0,
      sprints: 0,
    });
  }

  function getPlayerName(id: number) {
    return players.find(p => p.id === id)?.name || 'Unknown';
  }

  function getMatchInfo(id: number) {
    const match = matches.find(m => m.id === id);
    if (!match) return 'Unknown';
    return `${match.opponent} (${new Date(match.date).toLocaleDateString()})`;
  }

  // Aggregate stats by player for chart
  const playerAggregates = players.map(player => {
    const playerStats = stats.filter(s => s.player_id === player.id);
    return {
      name: player.name,
      goals: playerStats.reduce((sum, s) => sum + s.goals, 0),
      assists: playerStats.reduce((sum, s) => sum + s.assists, 0),
      matches: playerStats.length,
    };
  }).filter(p => p.matches > 0);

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
        <h1 className="text-3xl font-bold text-blaze-text">Player Stats</h1>
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light transition-colors"
          disabled={players.length === 0 || matches.length === 0}
        >
          <Plus className="w-5 h-5 mr-2" />
          Add Stats
        </button>
      </div>

      {players.length === 0 || matches.length === 0 ? (
        <div className="bg-blaze-surface rounded-xl shadow-sm p-12 text-center">
          <BarChart3 className="w-16 h-16 mx-auto text-gray-300 mb-4" />
          <h3 className="text-lg font-medium text-blaze-text mb-2">Can&apos;t add stats yet</h3>
          <p className="text-blaze-text-secondary">
            {players.length === 0 ? 'Add some players first. ' : ''}
            {matches.length === 0 ? 'Add some matches first.' : ''}
          </p>
        </div>
      ) : (
        <>
          {/* Chart */}
          {playerAggregates.length > 0 && (
            <div className="bg-blaze-surface rounded-xl shadow-sm p-6 mb-8">
              <h2 className="text-lg font-semibold mb-4">Goals & Assists by Player</h2>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={playerAggregates}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="goals" fill="#22c55e" name="Goals" />
                  <Bar dataKey="assists" fill="#3b82f6" name="Assists" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Stats Table */}
          <div className="bg-blaze-surface rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b">
              <h2 className="text-lg font-semibold">All Match Stats</h2>
            </div>
            {stats.length === 0 ? (
              <div className="p-8 text-center text-blaze-text-secondary">
                No stats recorded yet. Add stats for a player&apos;s match performance.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-blaze-surface-light">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase">Player</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase">Match</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-blaze-text-secondary uppercase">Min</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-blaze-text-secondary uppercase">G</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-blaze-text-secondary uppercase">A</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-blaze-text-secondary uppercase">Shots</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-blaze-text-secondary uppercase">Pass %</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-blaze-text-secondary uppercase">Tackles</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-blaze-text-secondary uppercase">Distance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {stats.map((stat) => (
                      <tr key={stat.id} className="hover:bg-blaze-surface-light">
                        <td className="px-4 py-3 text-sm font-medium text-blaze-text">
                          {getPlayerName(stat.player_id)}
                        </td>
                        <td className="px-4 py-3 text-sm text-blaze-text-secondary">
                          {getMatchInfo(stat.match_id)}
                        </td>
                        <td className="px-4 py-3 text-sm text-center">{stat.minutes_played}</td>
                        <td className="px-4 py-3 text-sm text-center font-medium text-blaze-green">{stat.goals}</td>
                        <td className="px-4 py-3 text-sm text-center font-medium text-blue-600">{stat.assists}</td>
                        <td className="px-4 py-3 text-sm text-center">
                          {stat.shots_on_target}/{stat.shots}
                        </td>
                        <td className="px-4 py-3 text-sm text-center">
                          {stat.passes_attempted > 0
                            ? `${Math.round((stat.passes_completed / stat.passes_attempted) * 100)}%`
                            : '-'}
                        </td>
                        <td className="px-4 py-3 text-sm text-center">
                          {stat.tackles_won}/{stat.tackles}
                        </td>
                        <td className="px-4 py-3 text-sm text-center">{stat.distance_covered} km</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Add Stats Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 overflow-y-auto py-8">
          <div className="bg-blaze-surface rounded-xl p-6 w-full max-w-lg mx-4">
            <h2 className="text-xl font-bold mb-4">Add Match Stats</h2>
            <form onSubmit={handleSubmit}>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Player *</label>
                    <select
                      required
                      value={selectedPlayer || ''}
                      onChange={(e) => setSelectedPlayer(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue"
                    >
                      <option value="">Select player</option>
                      {players.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Match *</label>
                    <select
                      required
                      value={selectedMatch || ''}
                      onChange={(e) => setSelectedMatch(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue"
                    >
                      <option value="">Select match</option>
                      {matches.map((m) => (
                        <option key={m.id} value={m.id}>
                          vs {m.opponent} ({new Date(m.date).toLocaleDateString()})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Minutes</label>
                    <input
                      type="number"
                      min="0"
                      max="120"
                      value={formData.minutes_played}
                      onChange={(e) => setFormData({ ...formData, minutes_played: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Goals</label>
                    <input
                      type="number"
                      min="0"
                      value={formData.goals}
                      onChange={(e) => setFormData({ ...formData, goals: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Assists</label>
                    <input
                      type="number"
                      min="0"
                      value={formData.assists}
                      onChange={(e) => setFormData({ ...formData, assists: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Shots</label>
                    <input
                      type="number"
                      min="0"
                      value={formData.shots}
                      onChange={(e) => setFormData({ ...formData, shots: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-blaze-text-secondary mb-1">On Target</label>
                    <input
                      type="number"
                      min="0"
                      value={formData.shots_on_target}
                      onChange={(e) => setFormData({ ...formData, shots_on_target: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Passes Completed</label>
                    <input
                      type="number"
                      min="0"
                      value={formData.passes_completed}
                      onChange={(e) => setFormData({ ...formData, passes_completed: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Passes Attempted</label>
                    <input
                      type="number"
                      min="0"
                      value={formData.passes_attempted}
                      onChange={(e) => setFormData({ ...formData, passes_attempted: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Tackles</label>
                    <input
                      type="number"
                      min="0"
                      value={formData.tackles}
                      onChange={(e) => setFormData({ ...formData, tackles: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Tackles Won</label>
                    <input
                      type="number"
                      min="0"
                      value={formData.tackles_won}
                      onChange={(e) => setFormData({ ...formData, tackles_won: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Distance (km)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={formData.distance_covered}
                      onChange={(e) => setFormData({ ...formData, distance_covered: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Sprints</label>
                    <input
                      type="number"
                      min="0"
                      value={formData.sprints}
                      onChange={(e) => setFormData({ ...formData, sprints: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end space-x-3 mt-6">
                <button
                  type="button"
                  onClick={() => { setShowModal(false); resetForm(); }}
                  className="px-4 py-2 text-blaze-text-secondary hover:text-blaze-text-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light"
                >
                  Save Stats
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
