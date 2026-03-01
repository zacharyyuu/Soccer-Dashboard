import { useState, useEffect, useMemo } from 'react';
import AdminPageWrapper from '@/components/admin/AdminPageWrapper';
import DataTable from '@/components/admin/DataTable';
import type { Column } from '@/components/admin/DataTable';
import ConfirmModal from '@/components/admin/ConfirmModal';
import { useAuth } from '@/contexts/AuthContext';
import { announcementsAPI } from '@/lib/api';
import type { Announcement, AnnouncementCreate, AnnouncementType } from '@/lib/firebase/types';
import {
  Plus,
  Bell,
  Edit2,
  Trash2,
  Info,
  AlertTriangle,
  CheckCircle,
  AlertCircle,
} from 'lucide-react';

function formatDate(s: string) {
  const d = new Date(s);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const TYPE_CONFIG: Record<AnnouncementType, { label: string; bg: string; text: string; icon: typeof Info }> = {
  info:    { label: 'Info',    bg: 'bg-blaze-blue/15',    text: 'text-blaze-blue',  icon: Info },
  warning: { label: 'Warning', bg: 'bg-yellow-500/15',    text: 'text-yellow-400',  icon: AlertTriangle },
  success: { label: 'Success', bg: 'bg-blaze-green/15',   text: 'text-blaze-green', icon: CheckCircle },
  urgent:  { label: 'Urgent',  bg: 'bg-red-500/15',       text: 'text-red-400',     icon: AlertCircle },
};

const AVAILABLE_ROLES = ['admin', 'coach', 'player', 'analyst'] as const;

function isExpired(a: Announcement): boolean {
  if (!a.expiresAt) return false;
  return new Date(a.expiresAt) < new Date();
}

export default function NotificationsPage() {
  const { user } = useAuth();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);

  // Form state
  const [formTitle, setFormTitle] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formType, setFormType] = useState<AnnouncementType>('info');
  const [formTargetRoles, setFormTargetRoles] = useState<string[]>([]);
  const [formExpiresAt, setFormExpiresAt] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    loadAnnouncements();
  }, []);

  async function loadAnnouncements() {
    try {
      setLoading(true);
      const data = await announcementsAPI.getAll();
      setAnnouncements(data);
    } catch (err) {
      console.error('Failed to load announcements:', err);
    } finally {
      setLoading(false);
    }
  }

  function openCreate() {
    setEditing(null);
    setFormTitle('');
    setFormContent('');
    setFormType('info');
    setFormTargetRoles([]);
    setFormExpiresAt('');
    setModalOpen(true);
  }

  function openEdit(a: Announcement) {
    setEditing(a);
    setFormTitle(a.title);
    setFormContent(a.content);
    setFormType(a.type);
    setFormTargetRoles([...a.targetRoles]);
    setFormExpiresAt(a.expiresAt ? a.expiresAt.slice(0, 10) : '');
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;
    setModalOpen(false);
    setEditing(null);
  }

  function toggleRole(role: string) {
    setFormTargetRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  }

  async function handleSave() {
    if (!formTitle.trim() || !formContent.trim()) return;
    setSaving(true);
    try {
      const payload: AnnouncementCreate = {
        title: formTitle.trim(),
        content: formContent.trim(),
        type: formType,
        targetRoles: formTargetRoles,
        expiresAt: formExpiresAt ? new Date(formExpiresAt + 'T23:59:59').toISOString() : undefined,
      };

      if (editing) {
        const updated = await announcementsAPI.update(editing.id, payload);
        setAnnouncements((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      } else {
        const created = await announcementsAPI.create(payload, user!.id);
        setAnnouncements((prev) => [created, ...prev]);
      }
      closeModal();
    } catch (err) {
      console.error('Failed to save announcement:', err);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await announcementsAPI.delete(deleteTarget.id);
      setAnnouncements((prev) => prev.filter((a) => a.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      console.error('Failed to delete announcement:', err);
    } finally {
      setDeleting(false);
    }
  }

  const columns: Column<Announcement>[] = useMemo(
    () => [
      {
        key: 'title',
        label: 'Title',
        sortable: true,
        render: (a) => (
          <span className="font-medium text-blaze-text">{a.title}</span>
        ),
      },
      {
        key: 'type',
        label: 'Type',
        sortable: true,
        render: (a) => {
          const cfg = TYPE_CONFIG[a.type];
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
        key: 'targetRoles',
        label: 'Target Roles',
        render: (a) =>
          a.targetRoles.length === 0 ? (
            <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-blaze-surface-light text-blaze-text-secondary">
              All
            </span>
          ) : (
            <div className="flex flex-wrap gap-1">
              {a.targetRoles.map((role) => (
                <span
                  key={role}
                  className="px-2 py-0.5 text-xs font-medium rounded-full bg-blaze-surface-light text-blaze-text-secondary capitalize"
                >
                  {role}
                </span>
              ))}
            </div>
          ),
      },
      {
        key: 'createdAt',
        label: 'Created',
        sortable: true,
        render: (a) => (
          <span className="text-blaze-text-secondary text-xs">{formatDate(a.createdAt)}</span>
        ),
      },
      {
        key: 'status',
        label: 'Status',
        render: (a) => {
          const expired = isExpired(a);
          return (
            <span
              className={`px-2 py-0.5 text-xs font-medium rounded-full ${
                expired
                  ? 'bg-red-500/15 text-red-400'
                  : 'bg-blaze-green/15 text-blaze-green'
              }`}
            >
              {expired ? 'Expired' : 'Active'}
            </span>
          );
        },
      },
      {
        key: 'actions',
        label: 'Actions',
        render: (a) => (
          <div className="flex items-center gap-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                openEdit(a);
              }}
              className="p-1.5 rounded-lg text-blaze-text-secondary hover:text-blaze-blue hover:bg-blaze-blue/10 transition-colors"
              title="Edit"
            >
              <Edit2 className="w-4 h-4" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setDeleteTarget(a);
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
    []
  );

  return (
    <AdminPageWrapper title="Announcements" subtitle="Create and manage announcements for your team">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2 text-blaze-text-secondary">
          <Bell className="w-5 h-5" />
          <span className="text-sm">{announcements.length} announcement{announcements.length !== 1 ? 's' : ''}</span>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light transition-colors text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          Create Announcement
        </button>
      </div>

      {/* Table */}
      <DataTable
        columns={columns}
        data={announcements}
        loading={loading}
        searchKeys={['title', 'content']}
        searchPlaceholder="Search announcements..."
        emptyMessage="No announcements yet"
        emptyIcon={<Bell className="w-12 h-12 opacity-50" />}
      />

      {/* Create/Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={closeModal}
        >
          <div
            className="bg-blaze-surface rounded-xl border border-blaze-border shadow-xl w-full max-w-lg p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold text-blaze-text mb-4">
              {editing ? 'Edit Announcement' : 'Create Announcement'}
            </h2>

            <div className="space-y-4">
              {/* Title */}
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Title</label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Announcement title"
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text placeholder-blaze-text-muted focus:ring-2 focus:ring-blaze-blue focus:border-transparent transition-colors"
                />
              </div>

              {/* Content */}
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Content</label>
                <textarea
                  value={formContent}
                  onChange={(e) => setFormContent(e.target.value)}
                  placeholder="Write your announcement..."
                  rows={5}
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text placeholder-blaze-text-muted focus:ring-2 focus:ring-blaze-blue focus:border-transparent transition-colors resize-none"
                />
              </div>

              {/* Type */}
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Type</label>
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value as AnnouncementType)}
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent transition-colors"
                >
                  <option value="info">Info</option>
                  <option value="warning">Warning</option>
                  <option value="success">Success</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>

              {/* Target Roles */}
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
                  Target Roles <span className="text-blaze-text-muted font-normal">(leave empty for all)</span>
                </label>
                <div className="flex flex-wrap gap-3 mt-1">
                  {AVAILABLE_ROLES.map((role) => (
                    <label key={role} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formTargetRoles.includes(role)}
                        onChange={() => toggleRole(role)}
                        className="w-4 h-4 rounded border-blaze-border bg-blaze-surface-light text-blaze-blue focus:ring-blaze-blue focus:ring-offset-0"
                      />
                      <span className="text-sm text-blaze-text capitalize">{role}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Expires At */}
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
                  Expires At <span className="text-blaze-text-muted font-normal">(optional)</span>
                </label>
                <input
                  type="date"
                  value={formExpiresAt}
                  onChange={(e) => setFormExpiresAt(e.target.value)}
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent transition-colors"
                />
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-3 mt-6">
              <button
                onClick={closeModal}
                disabled={saving}
                className="flex-1 py-2 px-4 border border-blaze-border text-blaze-text-secondary rounded-lg hover:bg-blaze-surface-light disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving || !formTitle.trim() || !formContent.trim()}
                className="flex-1 py-2 px-4 bg-blaze-blue text-white font-medium rounded-lg hover:bg-blaze-blue-light disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                {saving && (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                )}
                {editing ? 'Update' : 'Create'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      <ConfirmModal
        isOpen={!!deleteTarget}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        title="Delete Announcement"
        message={`Are you sure you want to delete "${deleteTarget?.title}"? This action cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
      />
    </AdminPageWrapper>
  );
}
