import { useState, useEffect, useCallback, useRef } from 'react';
import AdminLayout from '@/components/admin/AdminLayout';
import DataTable from '@/components/admin/DataTable';
import ConfirmModal from '@/components/admin/ConfirmModal';
import { matchesAPI, seasonsAPI } from '@/lib/api';
import type { Match, MatchCreate, MatchStatus, Season } from '@/lib/firebase/types';
import type { Column } from '@/components/admin/DataTable';
import {
  Plus, Upload, Download, Edit2, Trash2, Eye, EyeOff,
  X, ChevronDown, FileSpreadsheet, AlertCircle, CheckCircle2,
} from 'lucide-react';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatDate(s: string): string {
  const d = new Date(s);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const STATUS_OPTIONS: MatchStatus[] = ['scheduled', 'live', 'completed', 'cancelled'];

const STATUS_BADGE: Record<MatchStatus, string> = {
  completed: 'bg-blaze-green/15 text-blaze-green',
  scheduled: 'bg-blaze-blue/15 text-blaze-blue',
  live: 'bg-yellow-500/15 text-yellow-400 animate-pulse',
  cancelled: 'bg-red-500/15 text-red-400',
};

function emptyForm(): MatchCreate {
  return {
    date: new Date().toISOString().slice(0, 10),
    opponent: '',
    team: '',
    homeScore: 0,
    awayScore: 0,
    venue: '',
    notes: '',
    status: 'scheduled',
    seasonId: '',
    isPublished: false,
  };
}

// ---------------------------------------------------------------------------
// CSV Parsing
// ---------------------------------------------------------------------------

function parseCSV(text: string): Record<string, string>[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map((h) => h.trim());
  const rows: Record<string, string>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(',').map((v) => v.trim());
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = values[idx] ?? '';
    });
    rows.push(row);
  }

  return rows;
}

function csvRowToMatchCreate(row: Record<string, string>): MatchCreate {
  return {
    date: row.date || new Date().toISOString().slice(0, 10),
    opponent: row.opponent || 'Unknown',
    team: row.team || '',
    homeScore: row.homeScore ? Number(row.homeScore) : undefined,
    awayScore: row.awayScore ? Number(row.awayScore) : undefined,
    venue: row.venue || undefined,
    notes: row.notes || undefined,
    status: (STATUS_OPTIONS.includes(row.status as MatchStatus) ? row.status : 'scheduled') as MatchStatus,
  };
}

// ---------------------------------------------------------------------------
// Modal Shell
// ---------------------------------------------------------------------------

function ModalShell({
  isOpen,
  onClose,
  title,
  children,
  wide,
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-start justify-center z-50 p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className={`bg-blaze-surface rounded-xl border border-blaze-border shadow-xl w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} my-8`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-blaze-border">
          <h2 className="text-lg font-semibold text-blaze-text">{title}</h2>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-blaze-surface-light text-blaze-text-muted transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Match Form (shared between Create & Edit)
// ---------------------------------------------------------------------------

function MatchForm({
  form,
  setForm,
  seasons,
  onSubmit,
  submitting,
  submitLabel,
}: {
  form: MatchCreate;
  setForm: React.Dispatch<React.SetStateAction<MatchCreate>>;
  seasons: Season[];
  onSubmit: () => void;
  submitting: boolean;
  submitLabel: string;
}) {
  const inputCls =
    'w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text placeholder-blaze-text-muted focus:ring-2 focus:ring-blaze-blue focus:border-transparent transition-colors';

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="space-y-4"
    >
      {/* Date + Status */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
            Date <span className="text-red-400">*</span>
          </label>
          <input
            type="date"
            required
            value={form.date?.slice(0, 10) ?? ''}
            onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
            className={inputCls}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Status</label>
          <select
            value={form.status ?? 'scheduled'}
            onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as MatchStatus }))}
            className={inputCls}
          >
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Opponent + Team */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
            Opponent <span className="text-red-400">*</span>
          </label>
          <input
            type="text"
            required
            placeholder="Opponent team name"
            value={form.opponent}
            onChange={(e) => setForm((f) => ({ ...f, opponent: e.target.value }))}
            className={inputCls}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Team</label>
          <input
            type="text"
            placeholder="Your team name"
            value={form.team ?? ''}
            onChange={(e) => setForm((f) => ({ ...f, team: e.target.value }))}
            className={inputCls}
          />
        </div>
      </div>

      {/* Scores */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Home Score</label>
          <input
            type="number"
            min={0}
            value={form.homeScore ?? 0}
            onChange={(e) => setForm((f) => ({ ...f, homeScore: Number(e.target.value) }))}
            className={inputCls}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Away Score</label>
          <input
            type="number"
            min={0}
            value={form.awayScore ?? 0}
            onChange={(e) => setForm((f) => ({ ...f, awayScore: Number(e.target.value) }))}
            className={inputCls}
          />
        </div>
      </div>

      {/* Venue */}
      <div>
        <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Venue</label>
        <input
          type="text"
          placeholder="Match venue"
          value={form.venue ?? ''}
          onChange={(e) => setForm((f) => ({ ...f, venue: e.target.value }))}
          className={inputCls}
        />
      </div>

      {/* Season */}
      <div>
        <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Season</label>
        <select
          value={form.seasonId ?? ''}
          onChange={(e) => setForm((f) => ({ ...f, seasonId: e.target.value || undefined }))}
          className={inputCls}
        >
          <option value="">No season</option>
          {seasons.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {/* Notes */}
      <div>
        <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Notes</label>
        <textarea
          placeholder="Optional notes..."
          rows={2}
          value={form.notes ?? ''}
          onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
          className={inputCls}
        />
      </div>

      {/* Published toggle */}
      <label className="flex items-center gap-3 cursor-pointer">
        <div
          className={`relative w-10 h-6 rounded-full transition-colors ${
            form.isPublished ? 'bg-blaze-green' : 'bg-blaze-surface-light border border-blaze-border'
          }`}
          onClick={() => setForm((f) => ({ ...f, isPublished: !f.isPublished }))}
        >
          <div
            className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${
              form.isPublished ? 'translate-x-5' : 'translate-x-1'
            }`}
          />
        </div>
        <span className="text-sm text-blaze-text-secondary">Published</span>
      </label>

      {/* Submit */}
      <div className="flex justify-end gap-3 pt-2">
        <button
          type="submit"
          disabled={submitting}
          className="flex items-center gap-2 px-5 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
        >
          {submitting && (
            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          )}
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Bulk Import Modal
// ---------------------------------------------------------------------------

function BulkImportModal({
  isOpen,
  onClose,
  onImported,
}: {
  isOpen: boolean;
  onClose: () => void;
  onImported: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [csvRows, setCsvRows] = useState<Record<string, string>[]>([]);
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);

  const reset = useCallback(() => {
    setCsvRows([]);
    setFileName('');
    setImporting(false);
    setResult(null);
    if (fileRef.current) fileRef.current.value = '';
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setResult(null);
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      const rows = parseCSV(text);
      setCsvRows(rows);
    };
    reader.readAsText(file);
  };

  const handleImport = async () => {
    if (csvRows.length === 0) return;
    setImporting(true);
    setResult(null);
    try {
      const payload = csvRows.map(csvRowToMatchCreate);
      const imported = await matchesAPI.bulkImport(payload);
      setResult({ success: true, message: `Successfully imported ${imported.length} matches.` });
      onImported();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Import failed';
      setResult({ success: false, message });
    } finally {
      setImporting(false);
    }
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const previewRows = csvRows.slice(0, 5);
  const previewHeaders = previewRows.length > 0 ? Object.keys(previewRows[0]) : [];

  return (
    <ModalShell isOpen={isOpen} onClose={handleClose} title="Bulk Import Matches" wide>
      <div className="space-y-4">
        <p className="text-sm text-blaze-text-secondary">
          Upload a <strong>.csv</strong> file with columns:{' '}
          <code className="px-1.5 py-0.5 bg-blaze-surface-light rounded text-xs text-blaze-text">
            date,opponent,team,homeScore,awayScore,venue,notes,status
          </code>
        </p>

        {/* File Input */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-2 px-4 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text-secondary hover:text-blaze-text hover:bg-blaze-surface-light transition-colors text-sm"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Choose CSV File
          </button>
          {fileName && <span className="text-sm text-blaze-text-muted truncate">{fileName}</span>}
          <input
            ref={fileRef}
            type="file"
            accept=".csv"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {/* Preview table */}
        {previewRows.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs text-blaze-text-muted">
              Preview (first {previewRows.length} of {csvRows.length} rows)
            </p>
            <div className="overflow-x-auto rounded-lg border border-blaze-border">
              <table className="min-w-full text-xs">
                <thead className="bg-blaze-surface-light">
                  <tr>
                    {previewHeaders.map((h) => (
                      <th key={h} className="px-3 py-2 text-left text-blaze-text-secondary font-medium uppercase">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-blaze-border">
                  {previewRows.map((row, i) => (
                    <tr key={i} className="hover:bg-blaze-surface-light/50">
                      {previewHeaders.map((h) => (
                        <td key={h} className="px-3 py-2 text-blaze-text whitespace-nowrap">
                          {row[h] || '-'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Result message */}
        {result && (
          <div
            className={`flex items-center gap-2 px-4 py-3 rounded-lg text-sm ${
              result.success
                ? 'bg-blaze-green/10 text-blaze-green border border-blaze-green/20'
                : 'bg-red-500/10 text-red-400 border border-red-500/20'
            }`}
          >
            {result.success ? (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
            )}
            {result.message}
          </div>
        )}

        {/* Actions */}
        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 border border-blaze-border text-blaze-text-secondary rounded-lg hover:bg-blaze-surface-light transition-colors"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleImport}
            disabled={csvRows.length === 0 || importing}
            className="flex items-center gap-2 px-5 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
          >
            {importing && (
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            )}
            Import {csvRows.length} Matches
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

// ---------------------------------------------------------------------------
// Status Dropdown (inline in action column)
// ---------------------------------------------------------------------------

function StatusDropdown({
  current,
  onChange,
}: {
  current: MatchStatus;
  onChange: (status: MatchStatus) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 text-xs text-blaze-text-secondary hover:text-blaze-text transition-colors"
        title="Change status"
      >
        Status <ChevronDown className="w-3 h-3" />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 w-36 bg-blaze-surface border border-blaze-border rounded-lg shadow-xl z-20 py-1">
          {STATUS_OPTIONS.map((s) => (
            <button
              key={s}
              onClick={() => {
                if (s !== current) onChange(s);
                setOpen(false);
              }}
              className={`w-full text-left px-3 py-1.5 text-sm hover:bg-blaze-surface-light transition-colors ${
                s === current ? 'text-blaze-blue font-medium' : 'text-blaze-text-secondary'
              }`}
            >
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------

export default function AdminMatchesPage() {
  // Data
  const [matches, setMatches] = useState<Match[]>([]);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [filterStatus, setFilterStatus] = useState<MatchStatus | ''>('');
  const [filterSeason, setFilterSeason] = useState('');
  const [filterTeam, setFilterTeam] = useState('');

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [editMatch, setEditMatch] = useState<Match | null>(null);
  const [deleteMatch, setDeleteMatch] = useState<Match | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  // Form state
  const [form, setForm] = useState<MatchCreate>(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // ------ Data loading ------

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const filters: { status?: MatchStatus; seasonId?: string } = {};
      if (filterStatus) filters.status = filterStatus;
      if (filterSeason) filters.seasonId = filterSeason;

      const [m, s] = await Promise.all([matchesAPI.getAll(filters), seasonsAPI.getAll()]);
      setMatches(m);
      setSeasons(s);
    } catch (err) {
      console.error('Failed to load matches:', err);
    } finally {
      setLoading(false);
    }
  }, [filterStatus, filterSeason]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Client-side team name filter on top of server-side filters
  const filteredMatches =
    filterTeam.trim().length > 0
      ? matches.filter((m) => m.team?.toLowerCase().includes(filterTeam.toLowerCase()))
      : matches;

  // ------ Handlers ------

  const handleCreate = async () => {
    setSubmitting(true);
    try {
      await matchesAPI.create(form);
      setCreateOpen(false);
      setForm(emptyForm());
      await loadData();
    } catch (err) {
      console.error('Failed to create match:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const openEdit = (match: Match) => {
    setForm({
      date: match.date,
      opponent: match.opponent,
      team: match.team,
      homeScore: match.homeScore,
      awayScore: match.awayScore,
      venue: match.venue ?? '',
      notes: match.notes ?? '',
      status: match.status,
      seasonId: match.seasonId ?? '',
      isPublished: match.isPublished,
    });
    setEditMatch(match);
  };

  const handleEdit = async () => {
    if (!editMatch) return;
    setSubmitting(true);
    try {
      await matchesAPI.update(editMatch.id, form);
      setEditMatch(null);
      setForm(emptyForm());
      await loadData();
    } catch (err) {
      console.error('Failed to update match:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (match: Match, status: MatchStatus) => {
    try {
      await matchesAPI.updateStatus(match.id, status);
      await loadData();
    } catch (err) {
      console.error('Failed to update status:', err);
    }
  };

  const handleTogglePublish = async (match: Match) => {
    try {
      await matchesAPI.togglePublish(match.id);
      await loadData();
    } catch (err) {
      console.error('Failed to toggle publish:', err);
    }
  };

  const handleDelete = async () => {
    if (!deleteMatch) return;
    setDeleting(true);
    try {
      await matchesAPI.delete(deleteMatch.id);
      setDeleteMatch(null);
      await loadData();
    } catch (err) {
      console.error('Failed to delete match:', err);
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = async () => {
    try {
      const data = await matchesAPI.exportAll();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `matches-export-${formatDate(new Date().toISOString())}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to export matches:', err);
    }
  };

  // ------ Seasons map for display ------
  const seasonMap = new Map(seasons.map((s) => [s.id, s.name]));

  // ------ Table Columns ------

  const columns: Column<Match>[] = [
    {
      key: 'date',
      label: 'Date',
      sortable: true,
      render: (m) => <span className="whitespace-nowrap">{formatDate(m.date)}</span>,
    },
    {
      key: 'opponent',
      label: 'Opponent',
      sortable: true,
      render: (m) => <span className="font-medium">{m.opponent}</span>,
    },
    {
      key: 'team',
      label: 'Team',
      sortable: true,
      render: (m) => <span className="text-blaze-text-secondary">{m.team || '-'}</span>,
    },
    {
      key: 'score',
      label: 'Score',
      render: (m) =>
        m.status === 'scheduled' ? (
          <span className="text-blaze-text-muted">-</span>
        ) : (
          <span className="font-bold">
            {m.homeScore} - {m.awayScore}
          </span>
        ),
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (m) => (
        <span className={`inline-block px-2 py-0.5 text-xs font-medium rounded-full ${STATUS_BADGE[m.status]}`}>
          {m.status.charAt(0).toUpperCase() + m.status.slice(1)}
        </span>
      ),
    },
    {
      key: 'isPublished',
      label: 'Published',
      render: (m) => (
        <span className="flex items-center gap-1.5">
          <span
            className={`w-2.5 h-2.5 rounded-full ${m.isPublished ? 'bg-blaze-green' : 'bg-blaze-text-muted/40'}`}
          />
          <span className="text-xs text-blaze-text-secondary">{m.isPublished ? 'Yes' : 'No'}</span>
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (m) => (
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => openEdit(m)}
            className="p-1.5 rounded-lg hover:bg-blaze-surface-light text-blaze-text-secondary hover:text-blaze-blue transition-colors"
            title="Edit"
          >
            <Edit2 className="w-4 h-4" />
          </button>
          <StatusDropdown current={m.status} onChange={(s) => handleStatusChange(m, s)} />
          <button
            onClick={() => handleTogglePublish(m)}
            className="p-1.5 rounded-lg hover:bg-blaze-surface-light text-blaze-text-secondary hover:text-blaze-text transition-colors"
            title={m.isPublished ? 'Unpublish' : 'Publish'}
          >
            {m.isPublished ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
          <button
            onClick={() => setDeleteMatch(m)}
            className="p-1.5 rounded-lg hover:bg-red-500/10 text-blaze-text-secondary hover:text-red-400 transition-colors"
            title="Delete"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  // ------ Filter bar select classes ------
  const selectCls =
    'px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-sm text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent transition-colors';

  return (
    <AdminLayout title="Match & Data Management" subtitle="Create, edit, import, and export matches">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as MatchStatus | '')}
            className={selectCls}
          >
            <option value="">All Statuses</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>

          <select
            value={filterSeason}
            onChange={(e) => setFilterSeason(e.target.value)}
            className={selectCls}
          >
            <option value="">All Seasons</option>
            {seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <input
            type="text"
            placeholder="Filter by team..."
            value={filterTeam}
            onChange={(e) => setFilterTeam(e.target.value)}
            className={`${selectCls} w-44 placeholder-blaze-text-muted`}
          />
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={() => setImportOpen(true)}
            className="flex items-center gap-2 px-3 py-2 border border-blaze-border text-blaze-text-secondary rounded-lg hover:bg-blaze-surface-light transition-colors text-sm"
          >
            <Upload className="w-4 h-4" />
            Import
          </button>
          <button
            onClick={handleExport}
            className="flex items-center gap-2 px-3 py-2 border border-blaze-border text-blaze-text-secondary rounded-lg hover:bg-blaze-surface-light transition-colors text-sm"
          >
            <Download className="w-4 h-4" />
            Export
          </button>
          <button
            onClick={() => {
              setForm(emptyForm());
              setCreateOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light transition-colors text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            New Match
          </button>
        </div>
      </div>

      {/* Table */}
      <DataTable<Match>
        columns={columns}
        data={filteredMatches}
        searchKeys={['opponent', 'team', 'venue']}
        searchPlaceholder="Search matches..."
        loading={loading}
        pageSize={20}
        emptyMessage="No matches found. Create one or adjust your filters."
      />

      {/* Create Modal */}
      <ModalShell
        isOpen={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setForm(emptyForm());
        }}
        title="Create Match"
      >
        <MatchForm
          form={form}
          setForm={setForm}
          seasons={seasons}
          onSubmit={handleCreate}
          submitting={submitting}
          submitLabel="Create Match"
        />
      </ModalShell>

      {/* Edit Modal */}
      <ModalShell
        isOpen={!!editMatch}
        onClose={() => {
          setEditMatch(null);
          setForm(emptyForm());
        }}
        title="Edit Match"
      >
        <MatchForm
          form={form}
          setForm={setForm}
          seasons={seasons}
          onSubmit={handleEdit}
          submitting={submitting}
          submitLabel="Save Changes"
        />
      </ModalShell>

      {/* Bulk Import Modal */}
      <BulkImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={loadData}
      />

      {/* Delete Confirm */}
      <ConfirmModal
        isOpen={!!deleteMatch}
        onConfirm={handleDelete}
        onCancel={() => setDeleteMatch(null)}
        title="Delete Match"
        message={
          deleteMatch
            ? `Are you sure you want to delete the match vs ${deleteMatch.opponent} on ${formatDate(deleteMatch.date)}? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
      />
    </AdminLayout>
  );
}
