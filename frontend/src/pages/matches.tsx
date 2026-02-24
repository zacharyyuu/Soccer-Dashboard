import { useEffect, useState } from 'react';
import { Plus, Edit2, Trash2, Calendar } from 'lucide-react';
import { matchesAPI, Match, MatchCreate } from '@/lib/api';
import { usePermissions } from '@/contexts/PermissionsContext';

const DEFAULT_TEAMS = ['School Varsity', 'YPL U18', 'First Team'];

export default function MatchesPage() {
  const { hasCapability } = usePermissions();
  const canManageMatches = hasCapability('manageMatches');
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingMatch, setEditingMatch] = useState<Match | null>(null);
  const [formData, setFormData] = useState<MatchCreate>({
    date: new Date().toISOString().split('T')[0],
    opponent: '',
    team: DEFAULT_TEAMS[0],
    homeScore: 0,
    awayScore: 0,
    venue: '',
    notes: '',
  });

  useEffect(() => {
    fetchMatches();
  }, []);

  async function fetchMatches() {
    try {
      const data = await matchesAPI.getAll();
      setMatches(data);
    } catch (error) {
      console.error('Failed to fetch matches:', error);
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const submitData = {
        ...formData,
        date: new Date(formData.date).toISOString(),
      };
      if (editingMatch) {
        await matchesAPI.update(editingMatch.id, submitData);
      } else {
        await matchesAPI.create(submitData);
      }
      setShowModal(false);
      setEditingMatch(null);
      resetForm();
      fetchMatches();
    } catch (error) {
      console.error('Failed to save match:', error);
      alert('Failed to save match');
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Are you sure you want to delete this match?')) return;
    try {
      await matchesAPI.delete(id);
      fetchMatches();
    } catch (error) {
      console.error('Failed to delete match:', error);
      alert('Failed to delete match');
    }
  }

  function resetForm() {
    setFormData({
      date: new Date().toISOString().split('T')[0],
      opponent: '',
      team: DEFAULT_TEAMS[0],
      homeScore: 0,
      awayScore: 0,
      venue: '',
      notes: '',
    });
  }

  function openEditModal(match: Match) {
    setEditingMatch(match);
    setFormData({
      date: new Date(match.date).toISOString().split('T')[0],
      opponent: match.opponent,
      team: match.team || DEFAULT_TEAMS[0],
      homeScore: match.homeScore,
      awayScore: match.awayScore,
      venue: match.venue || '',
      notes: match.notes || '',
    });
    setShowModal(true);
  }

  function openAddModal() {
    setEditingMatch(null);
    resetForm();
    setShowModal(true);
  }

  function getResultBadge(match: Match) {
    if (match.homeScore > match.awayScore) {
      return <span className="px-2 py-1 bg-blaze-green/20 text-blaze-green text-xs font-medium rounded">Win</span>;
    } else if (match.homeScore < match.awayScore) {
      return <span className="px-2 py-1 bg-red-500/20 text-red-400 text-xs font-medium rounded">Loss</span>;
    }
    return <span className="px-2 py-1 bg-blaze-surface-light text-blaze-text-secondary text-xs font-medium rounded">Draw</span>;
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
        <h1 className="text-3xl font-bold text-blaze-text">Matches</h1>
        {canManageMatches && (
          <button
            onClick={openAddModal}
            className="flex items-center px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light transition-colors"
          >
            <Plus className="w-5 h-5 mr-2" />
            Add Match
          </button>
        )}
      </div>

      {matches.length === 0 ? (
        <div className="bg-blaze-surface rounded-xl shadow-sm p-12 text-center">
          <Calendar className="w-16 h-16 mx-auto text-gray-300 mb-4" />
          <h3 className="text-lg font-medium text-blaze-text mb-2">No matches yet</h3>
          <p className="text-blaze-text-secondary mb-4">Record your first match to start tracking</p>
          {canManageMatches && (
            <button
              onClick={openAddModal}
              className="px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light"
            >
              Add Match
            </button>
          )}
        </div>
      ) : (
        <div className="bg-blaze-surface rounded-xl shadow-sm overflow-hidden">
          <table className="w-full">
            <thead className="bg-blaze-surface-light">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase">Date</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase">Team</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase">Opponent</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase">Score</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase">Result</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase">Venue</th>
                {canManageMatches && <th className="px-6 py-3 text-right text-xs font-medium text-blaze-text-secondary uppercase">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-blaze-border">
              {matches.map((match) => (
                <tr key={match.id} className="hover:bg-blaze-surface-light">
                  <td className="px-6 py-4 text-sm text-blaze-text">
                    {new Date(match.date).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4 text-sm text-blaze-text-secondary">
                    {match.team || '—'}
                  </td>
                  <td className="px-6 py-4 text-sm font-medium text-blaze-text">
                    {match.opponent}
                  </td>
                  <td className="px-6 py-4 text-sm font-bold text-blaze-text">
                    {match.homeScore} - {match.awayScore}
                  </td>
                  <td className="px-6 py-4">
                    {getResultBadge(match)}
                  </td>
                  <td className="px-6 py-4 text-sm text-blaze-text-secondary">
                    {match.venue || '-'}
                  </td>
                  {canManageMatches && (
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => openEditModal(match)}
                        className="p-2 text-blaze-text-muted hover:text-blue-600 transition-colors"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(match.id)}
                        className="p-2 text-blaze-text-muted hover:text-red-600 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-blaze-surface rounded-xl border border-blaze-border p-6 w-full max-w-md">
            <h2 className="text-xl font-bold mb-4 text-blaze-text">
              {editingMatch ? 'Edit Match' : 'Add Match'}
            </h2>
            <form onSubmit={handleSubmit}>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
                      Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={formData.date}
                      onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                      className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
                      Team *
                    </label>
                    <select
                      value={formData.team}
                      onChange={(e) => setFormData({ ...formData, team: e.target.value })}
                      className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                    >
                      {Array.from(new Set([...DEFAULT_TEAMS, ...matches.map(m => m.team).filter(Boolean)])).map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
                    Opponent *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.opponent}
                    onChange={(e) => setFormData({ ...formData, opponent: e.target.value })}
                    className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
                      Our Score
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={formData.homeScore}
                      onChange={(e) => setFormData({ ...formData, homeScore: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
                      Opponent Score
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={formData.awayScore}
                      onChange={(e) => setFormData({ ...formData, awayScore: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
                    Venue
                  </label>
                  <input
                    type="text"
                    value={formData.venue}
                    onChange={(e) => setFormData({ ...formData, venue: e.target.value })}
                    className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
                    Notes
                  </label>
                  <textarea
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    rows={3}
                    className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                  />
                </div>
              </div>
              <div className="flex justify-end space-x-3 mt-6">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-blaze-text-secondary hover:text-blaze-text"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light"
                >
                  {editingMatch ? 'Save Changes' : 'Add Match'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
