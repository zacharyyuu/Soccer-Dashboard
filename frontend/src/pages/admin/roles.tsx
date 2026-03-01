import { useState, useEffect, useCallback } from 'react';
import AdminPageWrapper from '@/components/admin/AdminPageWrapper';
import { CheckCircle, XCircle, Save, RotateCcw, AlertTriangle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionsContext';
import { permissionsService } from '@/lib/firebase/permissions';
import { PAGE_META, CAPABILITY_META } from '@/lib/permissionMeta';
import type { UserRole, RolePermissions, PageKey, CapabilityKey } from '@/lib/firebase/types';
import { DEFAULT_PERMISSIONS } from '@/lib/firebase/types';

const ROLES: { key: UserRole; label: string; color: string; barColor: string }[] = [
  { key: 'admin', label: 'Admin', color: 'text-purple-400', barColor: 'bg-purple-500' },
  { key: 'coach', label: 'Coach', color: 'text-blaze-blue', barColor: 'bg-blaze-blue' },
  { key: 'player', label: 'Player', color: 'text-blaze-green', barColor: 'bg-blaze-green' },
  { key: 'analyst', label: 'Analyst', color: 'text-orange-400', barColor: 'bg-orange-500' },
];

function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

export default function RolesPage() {
  const { user } = useAuth();
  const { allPermissions } = usePermissions();
  const [draft, setDraft] = useState<Record<string, RolePermissions>>(deepClone(allPermissions));
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  // Sync draft when Firestore permissions change (initial load or external update)
  useEffect(() => {
    setDraft(deepClone(allPermissions));
  }, [allPermissions]);

  const hasChanges = JSON.stringify(draft) !== JSON.stringify(allPermissions);

  const togglePage = useCallback((role: UserRole, pageKey: PageKey) => {
    setDraft((prev) => {
      const next = deepClone(prev);
      const current = next[role].pages[pageKey];
      // Warn if admin is removing their own admin page access
      if (role === 'admin' && pageKey === 'admin' && current) {
        setWarning('Removing admin page access from the admin role will lock admins out of this panel.');
        return prev;
      }
      next[role].pages[pageKey] = !current;
      setWarning(null);
      return next;
    });
  }, []);

  const toggleCapability = useCallback((role: UserRole, capKey: CapabilityKey) => {
    setDraft((prev) => {
      const next = deepClone(prev);
      next[role].capabilities[capKey] = !next[role].capabilities[capKey];
      setWarning(null);
      return next;
    });
  }, []);

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    setSaveMessage(null);
    try {
      for (const role of ROLES) {
        const roleDraft = draft[role.key];
        const roleCurrent = allPermissions[role.key];
        // Only save if changed
        if (JSON.stringify(roleDraft) !== JSON.stringify(roleCurrent)) {
          await permissionsService.updatePermissions(
            role.key,
            { pages: roleDraft.pages, capabilities: roleDraft.capabilities },
            user.id,
          );
        }
      }
      setSaveMessage({ type: 'success', text: 'Permissions saved successfully' });
      setTimeout(() => setSaveMessage(null), 3000);
    } catch (err) {
      setSaveMessage({ type: 'error', text: 'Failed to save permissions' });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setDraft(deepClone(allPermissions));
    setWarning(null);
    setSaveMessage(null);
  };

  const handleResetToDefaults = async () => {
    if (!confirm('Reset all roles to factory defaults? This will overwrite any custom permissions.')) return;
    if (!user) return;
    setSaving(true);
    try {
      for (const role of ROLES) {
        await permissionsService.updatePermissions(
          role.key,
          { pages: DEFAULT_PERMISSIONS[role.key].pages, capabilities: DEFAULT_PERMISSIONS[role.key].capabilities },
          user.id,
        );
      }
      setSaveMessage({ type: 'success', text: 'Permissions reset to defaults' });
      setTimeout(() => setSaveMessage(null), 3000);
    } catch {
      setSaveMessage({ type: 'error', text: 'Failed to reset permissions' });
    } finally {
      setSaving(false);
    }
  };

  // Counts
  const totalItems = PAGE_META.length + CAPABILITY_META.length;

  return (
    <AdminPageWrapper title="Roles & Permissions" subtitle="Configure feature access for each role">
      {/* Save Bar */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          {saveMessage && (
            <span className={`text-sm ${saveMessage.type === 'success' ? 'text-blaze-green' : 'text-red-400'}`}>
              {saveMessage.text}
            </span>
          )}
          {warning && (
            <span className="text-sm text-yellow-400 flex items-center gap-1">
              <AlertTriangle className="w-4 h-4" />
              {warning}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleResetToDefaults}
            disabled={saving}
            className="px-3 py-1.5 text-xs text-blaze-text-secondary border border-blaze-border rounded-lg hover:bg-blaze-surface-light transition-colors disabled:opacity-50"
          >
            Factory Defaults
          </button>
          <button
            onClick={handleReset}
            disabled={!hasChanges || saving}
            className="px-3 py-2 text-sm text-blaze-text-secondary border border-blaze-border rounded-lg hover:bg-blaze-surface-light transition-colors disabled:opacity-50 flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            Discard
          </button>
          <button
            onClick={handleSave}
            disabled={!hasChanges || saving}
            className="px-4 py-2 text-sm bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light transition-colors disabled:opacity-50 flex items-center gap-1.5"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>

      {/* Role Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {ROLES.map((role) => {
          const perms = draft[role.key];
          if (!perms) return null;
          const enabledPages = Object.values(perms.pages).filter(Boolean).length;
          const enabledCaps = Object.values(perms.capabilities).filter(Boolean).length;
          const accessCount = enabledPages + enabledCaps;
          return (
            <div key={role.key} className="bg-blaze-surface rounded-xl border border-blaze-border p-4">
              <div className="flex items-center justify-between mb-2">
                <span className={`text-sm font-semibold ${role.color}`}>{role.label}</span>
                <span className="text-xs text-blaze-text-muted">{accessCount}/{totalItems}</span>
              </div>
              <div className="w-full bg-blaze-surface-light rounded-full h-1.5">
                <div
                  className={`h-1.5 rounded-full transition-all ${role.barColor}`}
                  style={{ width: `${(accessCount / totalItems) * 100}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Page Access Matrix */}
      <h3 className="text-sm font-semibold text-blaze-text-secondary uppercase tracking-wider mb-2">Page Access</h3>
      <div className="bg-blaze-surface rounded-xl border border-blaze-border overflow-hidden mb-6">
        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead className="bg-blaze-surface-light">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase tracking-wider">
                  Page
                </th>
                {ROLES.map((role) => (
                  <th key={role.key} className="px-6 py-3 text-center text-xs font-medium uppercase tracking-wider">
                    <span className={role.color}>{role.label}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-blaze-border">
              {PAGE_META.map((page) => (
                <tr key={page.key} className="hover:bg-blaze-surface-light/50 transition-colors">
                  <td className="px-6 py-3">
                    <p className="text-sm font-medium text-blaze-text">{page.label}</p>
                    <p className="text-xs text-blaze-text-muted">{page.description}</p>
                  </td>
                  {ROLES.map((role) => {
                    const enabled = draft[role.key]?.pages[page.key] ?? false;
                    return (
                      <td key={role.key} className="px-6 py-3 text-center">
                        <button
                          onClick={() => togglePage(role.key, page.key)}
                          className="inline-flex items-center justify-center transition-colors hover:opacity-80"
                        >
                          {enabled ? (
                            <CheckCircle className="w-5 h-5 text-blaze-green" />
                          ) : (
                            <XCircle className="w-5 h-5 text-blaze-text-muted hover:text-blaze-text-secondary" />
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Capability Matrix */}
      <h3 className="text-sm font-semibold text-blaze-text-secondary uppercase tracking-wider mb-2">Capabilities</h3>
      <div className="bg-blaze-surface rounded-xl border border-blaze-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead className="bg-blaze-surface-light">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-blaze-text-secondary uppercase tracking-wider">
                  Capability
                </th>
                {ROLES.map((role) => (
                  <th key={role.key} className="px-6 py-3 text-center text-xs font-medium uppercase tracking-wider">
                    <span className={role.color}>{role.label}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-blaze-border">
              {CAPABILITY_META.map((cap) => (
                <tr key={cap.key} className="hover:bg-blaze-surface-light/50 transition-colors">
                  <td className="px-6 py-3">
                    <p className="text-sm font-medium text-blaze-text">{cap.label}</p>
                    <p className="text-xs text-blaze-text-muted">{cap.description}</p>
                  </td>
                  {ROLES.map((role) => {
                    const enabled = draft[role.key]?.capabilities[cap.key] ?? false;
                    return (
                      <td key={role.key} className="px-6 py-3 text-center">
                        <button
                          onClick={() => toggleCapability(role.key, cap.key)}
                          className="inline-flex items-center justify-center transition-colors hover:opacity-80"
                        >
                          {enabled ? (
                            <CheckCircle className="w-5 h-5 text-blaze-green" />
                          ) : (
                            <XCircle className="w-5 h-5 text-blaze-text-muted hover:text-blaze-text-secondary" />
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Legend */}
      <div className="mt-4 flex items-center gap-6 text-sm text-blaze-text-secondary">
        <div className="flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-blaze-green" />
          <span>Enabled</span>
        </div>
        <div className="flex items-center gap-2">
          <XCircle className="w-4 h-4 text-blaze-text-muted" />
          <span>Disabled</span>
        </div>
        <span className="text-xs text-blaze-text-muted">Click any icon to toggle. Changes are not saved until you press Save.</span>
      </div>
    </AdminPageWrapper>
  );
}
