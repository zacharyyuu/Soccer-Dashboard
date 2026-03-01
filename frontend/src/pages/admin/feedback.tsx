import { useState, useEffect, useMemo } from 'react';
import AdminPageWrapper from '@/components/admin/AdminPageWrapper';
import DataTable from '@/components/admin/DataTable';
import type { Column } from '@/components/admin/DataTable';
import ConfirmModal from '@/components/admin/ConfirmModal';
import { useAuth } from '@/contexts/AuthContext';
import { feedbackAPI } from '@/lib/api';
import type { Feedback, FeedbackType, FeedbackStatus } from '@/lib/firebase/types';
import {
  Bug,
  Lightbulb,
  HelpCircle,
  MoreHorizontal,
  MessageCircle,
  Trash2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

function formatDate(s: string) {
  const d = new Date(s);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const TYPE_CONFIG: Record<FeedbackType, { label: string; bg: string; text: string; icon: typeof Bug }> = {
  bug:      { label: 'Bug',      bg: 'bg-red-500/15',       text: 'text-red-400',             icon: Bug },
  feature:  { label: 'Feature',  bg: 'bg-blaze-blue/15',    text: 'text-blaze-blue',          icon: Lightbulb },
  question: { label: 'Question', bg: 'bg-yellow-500/15',    text: 'text-yellow-400',          icon: HelpCircle },
  other:    { label: 'Other',    bg: 'bg-blaze-surface-light', text: 'text-blaze-text-secondary', icon: MoreHorizontal },
};

const STATUS_CONFIG: Record<FeedbackStatus, { label: string; bg: string; text: string }> = {
  open:        { label: 'Open',        bg: 'bg-yellow-500/15', text: 'text-yellow-400' },
  in_progress: { label: 'In Progress', bg: 'bg-blaze-blue/15', text: 'text-blaze-blue' },
  resolved:    { label: 'Resolved',    bg: 'bg-blaze-green/15', text: 'text-blaze-green' },
};

export default function FeedbackPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<Feedback[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter state
  const [filterType, setFilterType] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  // Expanded row
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Response form
  const [responseText, setResponseText] = useState('');
  const [responding, setResponding] = useState(false);

  // Status change
  const [changingStatus, setChangingStatus] = useState(false);

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<Feedback | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    loadFeedback();
  }, []);

  async function loadFeedback() {
    try {
      setLoading(true);
      const data = await feedbackAPI.getAll();
      setItems(data);
    } catch (err) {
      console.error('Failed to load feedback:', err);
    } finally {
      setLoading(false);
    }
  }

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filterType !== 'all' && item.type !== filterType) return false;
      if (filterStatus !== 'all' && item.status !== filterStatus) return false;
      return true;
    });
  }, [items, filterType, filterStatus]);

  function toggleExpand(id: string) {
    if (expandedId === id) {
      setExpandedId(null);
      setResponseText('');
    } else {
      setExpandedId(id);
      // Pre-fill with existing response if any
      const item = items.find((f) => f.id === id);
      setResponseText(item?.adminResponse || '');
    }
  }

  async function handleResponse(feedbackId: string) {
    if (!responseText.trim() || !user) return;
    setResponding(true);
    try {
      const updated = await feedbackAPI.addResponse(feedbackId, responseText.trim(), user.id);
      setItems((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      setResponseText('');
    } catch (err) {
      console.error('Failed to add response:', err);
    } finally {
      setResponding(false);
    }
  }

  async function handleStatusChange(feedbackId: string, newStatus: FeedbackStatus) {
    setChangingStatus(true);
    try {
      const updated = await feedbackAPI.updateStatus(feedbackId, newStatus);
      setItems((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
    } catch (err) {
      console.error('Failed to update status:', err);
    } finally {
      setChangingStatus(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await feedbackAPI.delete(deleteTarget.id);
      setItems((prev) => prev.filter((f) => f.id !== deleteTarget.id));
      if (expandedId === deleteTarget.id) {
        setExpandedId(null);
      }
      setDeleteTarget(null);
    } catch (err) {
      console.error('Failed to delete feedback:', err);
    } finally {
      setDeleting(false);
    }
  }

  const columns: Column<Feedback>[] = useMemo(
    () => [
      {
        key: 'type',
        label: 'Type',
        sortable: true,
        render: (f) => {
          const cfg = TYPE_CONFIG[f.type];
          const Icon = cfg.icon;
          return (
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full ${cfg.bg} ${cfg.text}`}>
              <Icon className="w-3 h-3" />
              {cfg.label}
            </span>
          );
        },
      },
      {
        key: 'title',
        label: 'Title',
        sortable: true,
        render: (f) => (
          <span className="font-medium text-blaze-text">{f.title}</span>
        ),
      },
      {
        key: 'submittedByName',
        label: 'Submitted By',
        sortable: true,
        render: (f) => (
          <span className="text-blaze-text-secondary text-sm">{f.submittedByName}</span>
        ),
      },
      {
        key: 'status',
        label: 'Status',
        sortable: true,
        render: (f) => {
          const cfg = STATUS_CONFIG[f.status];
          return (
            <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${cfg.bg} ${cfg.text}`}>
              {cfg.label}
            </span>
          );
        },
      },
      {
        key: 'createdAt',
        label: 'Created',
        sortable: true,
        render: (f) => (
          <span className="text-blaze-text-secondary text-xs">{formatDate(f.createdAt)}</span>
        ),
      },
      {
        key: 'actions',
        label: 'Actions',
        render: (f) => (
          <div className="flex items-center gap-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleExpand(f.id);
              }}
              className="p-1.5 rounded-lg text-blaze-text-secondary hover:text-blaze-blue hover:bg-blaze-blue/10 transition-colors"
              title={expandedId === f.id ? 'Collapse' : 'Expand'}
            >
              {expandedId === f.id ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setDeleteTarget(f);
              }}
              className="p-1.5 rounded-lg text-blaze-text-secondary hover:text-red-400 hover:bg-red-500/10 transition-colors"
              title="Delete"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ),
      },
    ],
    [expandedId]
  );

  // Count stats
  const openCount = items.filter((f) => f.status === 'open').length;
  const inProgressCount = items.filter((f) => f.status === 'in_progress').length;

  return (
    <AdminPageWrapper title="Feedback" subtitle="Review and respond to user feedback">
      {/* Stats Bar */}
      <div className="flex items-center gap-4 mb-6 text-sm">
        <div className="flex items-center gap-2 text-blaze-text-secondary">
          <MessageCircle className="w-5 h-5" />
          <span>{items.length} total</span>
        </div>
        {openCount > 0 && (
          <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-yellow-500/15 text-yellow-400">
            {openCount} open
          </span>
        )}
        {inProgressCount > 0 && (
          <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-blaze-blue/15 text-blaze-blue">
            {inProgressCount} in progress
          </span>
        )}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <div>
          <label className="block text-xs font-medium text-blaze-text-muted mb-1">Type</label>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="px-3 py-1.5 bg-blaze-surface-light border border-blaze-border rounded-lg text-sm text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent transition-colors"
          >
            <option value="all">All Types</option>
            <option value="bug">Bug</option>
            <option value="feature">Feature</option>
            <option value="question">Question</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-blaze-text-muted mb-1">Status</label>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-1.5 bg-blaze-surface-light border border-blaze-border rounded-lg text-sm text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent transition-colors"
          >
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <DataTable
        columns={columns}
        data={filteredItems}
        loading={loading}
        searchKeys={['title', 'description', 'submittedByName']}
        searchPlaceholder="Search feedback..."
        emptyMessage="No feedback found"
        emptyIcon={<MessageCircle className="w-12 h-12 opacity-50" />}
        onRowClick={(f) => toggleExpand(f.id)}
      />

      {/* Expanded Detail Panel */}
      {expandedId && (() => {
        const item = items.find((f) => f.id === expandedId);
        if (!item) return null;

        return (
          <div className="mt-4 bg-blaze-surface rounded-xl border border-blaze-border p-5 space-y-4">
            {/* Header */}
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  {(() => {
                    const cfg = TYPE_CONFIG[item.type];
                    const Icon = cfg.icon;
                    return (
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full ${cfg.bg} ${cfg.text}`}>
                        <Icon className="w-3 h-3" />
                        {cfg.label}
                      </span>
                    );
                  })()}
                  {(() => {
                    const cfg = STATUS_CONFIG[item.status];
                    return (
                      <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${cfg.bg} ${cfg.text}`}>
                        {cfg.label}
                      </span>
                    );
                  })()}
                </div>
                <h3 className="text-lg font-semibold text-blaze-text">{item.title}</h3>
                <p className="text-xs text-blaze-text-muted mt-0.5">
                  by {item.submittedByName} on {formatDate(item.createdAt)}
                </p>
              </div>
              <button
                onClick={() => toggleExpand(item.id)}
                className="p-1.5 rounded-lg text-blaze-text-secondary hover:text-blaze-text hover:bg-blaze-surface-light transition-colors"
              >
                <ChevronUp className="w-5 h-5" />
              </button>
            </div>

            {/* Description */}
            <div className="bg-blaze-bg rounded-lg p-4 border border-blaze-border">
              <p className="text-sm text-blaze-text whitespace-pre-wrap">{item.description}</p>
            </div>

            {/* Existing Admin Response */}
            {item.adminResponse && (
              <div className="bg-blaze-blue/5 rounded-lg p-4 border border-blaze-blue/20">
                <p className="text-xs font-medium text-blaze-blue mb-1">Admin Response</p>
                <p className="text-sm text-blaze-text whitespace-pre-wrap">{item.adminResponse}</p>
              </div>
            )}

            {/* Status Change + Response Form */}
            <div className="flex flex-col sm:flex-row gap-4">
              {/* Status Dropdown */}
              <div className="sm:w-48">
                <label className="block text-xs font-medium text-blaze-text-muted mb-1">Change Status</label>
                <select
                  value={item.status}
                  onChange={(e) => handleStatusChange(item.id, e.target.value as FeedbackStatus)}
                  disabled={changingStatus}
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-sm text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent transition-colors disabled:opacity-50"
                >
                  <option value="open">Open</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>

              {/* Response Form */}
              <div className="flex-1">
                <label className="block text-xs font-medium text-blaze-text-muted mb-1">
                  {item.adminResponse ? 'Update Response' : 'Add Response'}
                </label>
                <div className="flex gap-2">
                  <textarea
                    value={responseText}
                    onChange={(e) => setResponseText(e.target.value)}
                    placeholder="Write a response..."
                    rows={2}
                    className="flex-1 px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-sm text-blaze-text placeholder-blaze-text-muted focus:ring-2 focus:ring-blaze-blue focus:border-transparent transition-colors resize-none"
                  />
                  <button
                    onClick={() => handleResponse(item.id)}
                    disabled={responding || !responseText.trim()}
                    className="self-end px-4 py-2 bg-blaze-blue text-white text-sm font-medium rounded-lg hover:bg-blaze-blue-light disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
                  >
                    {responding && (
                      <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    )}
                    Send
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Delete Confirm Modal */}
      <ConfirmModal
        isOpen={!!deleteTarget}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        title="Delete Feedback"
        message={`Are you sure you want to delete "${deleteTarget?.title}"? This action cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
      />
    </AdminPageWrapper>
  );
}
