import { useState, useEffect, useCallback } from 'react';
import AdminPageWrapper from '@/components/admin/AdminPageWrapper';
import DataTable from '@/components/admin/DataTable';
import ConfirmModal from '@/components/admin/ConfirmModal';
import type { Column } from '@/components/admin/DataTable';
import {
  fixturesAPI, seasonsAPI, matchesAPI,
} from '@/lib/api';
import type {
  Fixture, FixtureCreate, FixtureStatus,
  Season, Match,
} from '@/lib/firebase/types';
import {
  Plus, Pencil, Trash2, X, Link2, Loader2, Filter,
} from 'lucide-react';

function formatDate(dateString: string): string {
  const d = new Date(dateString);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const STATUS_OPTIONS: FixtureStatus[] = ['scheduled', 'completed', 'cancelled', 'postponed'];

const statusBadge: Record<FixtureStatus, string> = {
  scheduled: 'bg-blaze-blue/15 text-blaze-blue',
  completed: 'bg-blaze-green/15 text-blaze-green',
  cancelled: 'bg-red-500/15 text-red-400',
  postponed: 'bg-yellow-500/15 text-yellow-400',
};

interface FixtureFormData {
  seasonId: string;
  date: string;
  opponent: string;
  team: string;
  venue: string;
  competition: string;
  status: FixtureStatus;
  notes: string;
}

const emptyForm: FixtureFormData = {
  seasonId: '',
  date: '',
  opponent: '',
  team: '',
  venue: '',
  competition: '',
  status: 'scheduled',
  notes: '',
};

export default function FixturesPage() {
  // Data
  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [filterSeason, setFilterSeason] = useState('');
  const [filterTeam, setFilterTeam] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Create/Edit modal
  const [showModal, setShowModal] = useState(false);
  const [editingFixture, setEditingFixture] = useState<Fixture | null>(null);
  const [form, setForm] = useState<FixtureFormData>(emptyForm);
  const [saving, setSaving] = useState(false);

  // Link to match modal
  const [linkFixture, setLinkFixture] = useState<Fixture | null>(null);
  const [linkMatchId, setLinkMatchId] = useState('');
  const [linking, setLinking] = useState(false);

  // Delete
  const [deleteTarget, setDeleteTarget] = useState<Fixture | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const filters: { seasonId?: string; status?: string; team?: string } = {};
      if (filterSeason) filters.seasonId = filterSeason;
      if (filterStatus) filters.status = filterStatus;
      if (filterTeam) filters.team = filterTeam;

      const [f, s, m] = await Promise.all([
        fixturesAPI.getAll(Object.keys(filters).length > 0 ? filters : undefined),
        seasonsAPI.getAll(),
        matchesAPI.getAll(),
      ]);
      setFixtures(f);
      setSeasons(s);
      setMatches(m);
    } catch (err) {
      console.error('Failed to load fixtures data:', err);
    } finally {
      setLoading(false);
    }
  }, [filterSeason, filterStatus, filterTeam]);

  useEffect(() => { loadData(); }, [loadData]);

  // Derive unique teams from fixtures for filter dropdown
  const uniqueTeams = Array.from(new Set(fixtures.map(f => f.team).filter(Boolean))).sort();

  // Season lookup map
  const seasonMap = seasons.reduce<Record<string, string>>((acc, s) => {
    acc[s.id] = s.name;
    return acc;
  }, {});

  const openCreate = () => {
    setEditingFixture(null);
    setForm(emptyForm);
    setShowModal(true);
  };

  const openEdit = (fixture: Fixture) => {
    setEditingFixture(fixture);
    setForm({
      seasonId: fixture.seasonId,
      date: fixture.date,
      opponent: fixture.opponent,
      team: fixture.team,
      venue: fixture.venue || '',
      competition: fixture.competition || '',
      status: fixture.status,
      notes: fixture.notes || '',
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.seasonId || !form.date || !form.opponent.trim() || !form.team.trim()) return;
    try {
      setSaving(true);
      const payload: FixtureCreate = {
        seasonId: form.seasonId,
        date: form.date,
        opponent: form.opponent.trim(),
        team: form.team.trim(),
        venue: form.venue.trim() || undefined,
        competition: form.competition.trim() || undefined,
        status: form.status,
        notes: form.notes.trim() || undefined,
      };

      if (editingFixture) {
        const updated = await fixturesAPI.update(editingFixture.id, payload);
        setFixtures(prev => prev.map(f => f.id === updated.id ? updated : f));
      } else {
        const created = await fixturesAPI.create(payload);
        setFixtures(prev => [...prev, created]);
      }
      setShowModal(false);
    } catch (err) {
      console.error('Failed to save fixture:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleLink = async () => {
    if (!linkFixture || !linkMatchId) return;
    try {
      setLinking(true);
      const updated = await fixturesAPI.linkToMatch(linkFixture.id, linkMatchId);
      setFixtures(prev => prev.map(f => f.id === updated.id ? updated : f));
      setLinkFixture(null);
      setLinkMatchId('');
    } catch (err) {
      console.error('Failed to link fixture to match:', err);
    } finally {
      setLinking(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await fixturesAPI.delete(deleteTarget.id);
      setFixtures(prev => prev.filter(f => f.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      console.error('Failed to delete fixture:', err);
    } finally {
      setDeleting(false);
    }
  };

  const columns: Column<Fixture>[] = [
    {
      key: 'date',
      label: 'Date',
      sortable: true,
      render: (f) => formatDate(f.date),
    },
    {
      key: 'opponent',
      label: 'Opponent',
      sortable: true,
    },
    {
      key: 'team',
      label: 'Team',
      sortable: true,
    },
    {
      key: 'venue',
      label: 'Venue',
      render: (f) => f.venue || '-',
    },
    {
      key: 'competition',
      label: 'Competition',
      render: (f) => f.competition || '-',
    },
    {
      key: 'status',
      label: 'Status',
      render: (f) => (
        <span className={`px-2 py-0.5 text-xs rounded-full font-medium ${statusBadge[f.status]}`}>
          {f.status}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (f) => (
        <div className="flex items-center gap-1 justify-end">
          <button
            onClick={(e) => { e.stopPropagation(); openEdit(f); }}
            className="p-1.5 rounded hover:bg-blaze-surface-light text-blaze-text-muted hover:text-blaze-text transition-colors"
            title="Edit fixture"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setLinkFixture(f);
              setLinkMatchId(f.matchId || '');
            }}
            className={`p-1.5 rounded hover:bg-blaze-surface-light transition-colors ${
              f.matchId
                ? 'text-blaze-green hover:text-blaze-green'
                : 'text-blaze-text-muted hover:text-blaze-blue'
            }`}
            title={f.matchId ? 'Re-link to match' : 'Link to match'}
          >
            <Link2 className="w-4 h-4" />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); setDeleteTarget(f); }}
            className="p-1.5 rounded hover:bg-red-500/15 text-blaze-text-muted hover:text-red-500 transition-colors"
            title="Delete fixture"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <AdminPageWrapper title="Fixtures" subtitle="Manage scheduled matches and results">
      <div className="space-y-6">
        {/* Filter bar + Create button */}
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-end justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-blaze-text-secondary">
              <Filter className="w-4 h-4" />
              <span className="text-sm font-medium">Filters:</span>
            </div>
            <select
              value={filterSeason}
              onChange={e => setFilterSeason(e.target.value)}
              className="px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text text-sm focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
            >
              <option value="">All Seasons</option>
              {seasons.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <select
              value={filterTeam}
              onChange={e => setFilterTeam(e.target.value)}
              className="px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text text-sm focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
            >
              <option value="">All Teams</option>
              {uniqueTeams.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={e => setFilterStatus(e.target.value)}
              className="px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text text-sm focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
            >
              <option value="">All Statuses</option>
              {STATUS_OPTIONS.map(s => (
                <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
              ))}
            </select>
          </div>
          <button
            onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light transition-colors flex-shrink-0"
          >
            <Plus className="w-4 h-4" />
            New Fixture
          </button>
        </div>

        {/* Data Table */}
        <DataTable
          columns={columns}
          data={fixtures}
          loading={loading}
          searchKeys={['opponent', 'team', 'venue', 'competition']}
          searchPlaceholder="Search fixtures..."
          emptyMessage="No fixtures found"
          pageSize={20}
        />
      </div>

      {/* Create/Edit Modal */}
      {showModal && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={() => !saving && setShowModal(false)}
        >
          <div
            className="bg-blaze-surface rounded-xl border border-blaze-border shadow-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-blaze-text">
                {editingFixture ? 'Edit Fixture' : 'New Fixture'}
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="p-1 rounded hover:bg-blaze-surface-light text-blaze-text-muted transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Season */}
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Season *</label>
                <select
                  value={form.seasonId}
                  onChange={e => setForm(prev => ({ ...prev, seasonId: e.target.value }))}
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                >
                  <option value="">Select season...</option>
                  {seasons.map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              {/* Date + Status row */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Date *</label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={e => setForm(prev => ({ ...prev, date: e.target.value }))}
                    className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={e => setForm(prev => ({ ...prev, status: e.target.value as FixtureStatus }))}
                    className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                  >
                    {STATUS_OPTIONS.map(s => (
                      <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Opponent */}
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Opponent *</label>
                <input
                  type="text"
                  value={form.opponent}
                  onChange={e => setForm(prev => ({ ...prev, opponent: e.target.value }))}
                  placeholder="e.g. City Academy"
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text placeholder-blaze-text-muted focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                />
              </div>

              {/* Team */}
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Team *</label>
                <input
                  type="text"
                  value={form.team}
                  onChange={e => setForm(prev => ({ ...prev, team: e.target.value }))}
                  placeholder="e.g. School Varsity"
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text placeholder-blaze-text-muted focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                />
              </div>

              {/* Venue + Competition */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Venue</label>
                  <input
                    type="text"
                    value={form.venue}
                    onChange={e => setForm(prev => ({ ...prev, venue: e.target.value }))}
                    placeholder="Home / Away / Neutral"
                    className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text placeholder-blaze-text-muted focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Competition</label>
                  <input
                    type="text"
                    value={form.competition}
                    onChange={e => setForm(prev => ({ ...prev, competition: e.target.value }))}
                    placeholder="e.g. League, Cup"
                    className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text placeholder-blaze-text-muted focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                  />
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Notes</label>
                <textarea
                  value={form.notes}
                  onChange={e => setForm(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder="Optional notes..."
                  rows={3}
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text placeholder-blaze-text-muted focus:ring-2 focus:ring-blaze-blue focus:border-transparent resize-none"
                />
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
                disabled={saving || !form.seasonId || !form.date || !form.opponent.trim() || !form.team.trim()}
                className="flex-1 py-2 px-4 bg-blaze-blue text-white font-medium rounded-lg hover:bg-blaze-blue-light disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                {editingFixture ? 'Save Changes' : 'Create Fixture'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Link to Match Modal */}
      {linkFixture && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={() => !linking && setLinkFixture(null)}
        >
          <div
            className="bg-blaze-surface rounded-xl border border-blaze-border shadow-xl w-full max-w-md p-6"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-lg font-semibold text-blaze-text">Link to Match</h3>
                <p className="text-sm text-blaze-text-secondary mt-0.5">
                  {formatDate(linkFixture.date)} vs {linkFixture.opponent}
                </p>
              </div>
              <button
                onClick={() => setLinkFixture(null)}
                className="p-1 rounded hover:bg-blaze-surface-light text-blaze-text-muted transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Match</label>
              <select
                value={linkMatchId}
                onChange={e => setLinkMatchId(e.target.value)}
                className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
              >
                <option value="">Select a match...</option>
                {matches.map(m => (
                  <option key={m.id} value={m.id}>
                    {formatDate(m.date)} - vs {m.opponent} ({m.team}) [{m.homeScore}-{m.awayScore}]
                  </option>
                ))}
              </select>
              {linkFixture.matchId && (
                <p className="text-xs text-blaze-text-muted mt-2">
                  Currently linked to match: {linkFixture.matchId}
                </p>
              )}
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setLinkFixture(null)}
                disabled={linking}
                className="flex-1 py-2 px-4 border border-blaze-border text-blaze-text-secondary rounded-lg hover:bg-blaze-surface-light disabled:opacity-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleLink}
                disabled={linking || !linkMatchId}
                className="flex-1 py-2 px-4 bg-blaze-blue text-white font-medium rounded-lg hover:bg-blaze-blue-light disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                {linking && <Loader2 className="w-4 h-4 animate-spin" />}
                Link Match
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirm */}
      <ConfirmModal
        isOpen={!!deleteTarget}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        title="Delete Fixture"
        message={`Are you sure you want to delete the fixture "${deleteTarget?.opponent}" on ${deleteTarget ? formatDate(deleteTarget.date) : ''}? This action cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
      />
    </AdminPageWrapper>
  );
}
