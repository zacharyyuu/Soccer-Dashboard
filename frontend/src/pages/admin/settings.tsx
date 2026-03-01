import AdminPageWrapper from '@/components/admin/AdminPageWrapper';
import { Construction } from 'lucide-react';

export default function SettingsPage() {
  return (
    <AdminPageWrapper title="Settings" subtitle="Configure app-wide settings">
      {/* Coming Soon Banner */}
      <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-xl p-4 mb-6 flex items-center gap-3">
        <Construction className="w-5 h-5 text-yellow-400 flex-shrink-0" />
        <div>
          <p className="text-sm font-medium text-yellow-400">Coming Soon</p>
          <p className="text-xs text-blaze-text-secondary">
            Settings are read-only placeholders for now. Editing will be enabled in a future update.
          </p>
        </div>
      </div>

      <div className="space-y-6">
        {/* General Section */}
        <div className="bg-blaze-surface rounded-xl border border-blaze-border p-5">
          <h3 className="text-sm font-semibold text-blaze-text mb-4">General</h3>
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-blaze-text-secondary mb-1">App Name</label>
              <input
                type="text"
                value="Blaze Analytics"
                disabled
                className="w-full max-w-md px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text-muted cursor-not-allowed"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-blaze-text-secondary mb-1">Timezone</label>
              <input
                type="text"
                value="Africa/Johannesburg (UTC+2)"
                disabled
                className="w-full max-w-md px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text-muted cursor-not-allowed"
              />
            </div>
          </div>
        </div>

        {/* Notification Defaults */}
        <div className="bg-blaze-surface rounded-xl border border-blaze-border p-5">
          <h3 className="text-sm font-semibold text-blaze-text mb-4">Notification Defaults</h3>
          <div className="space-y-3">
            {[
              { label: 'Email notifications for new registrations', checked: true },
              { label: 'In-app alerts for match results', checked: true },
              { label: 'Weekly activity digest', checked: false },
            ].map((item) => (
              <label key={item.label} className="flex items-center gap-3 cursor-not-allowed">
                <div
                  className={`relative w-10 h-6 rounded-full transition-colors ${
                    item.checked ? 'bg-blaze-green/50' : 'bg-blaze-surface-light border border-blaze-border'
                  }`}
                >
                  <div
                    className={`absolute top-1 w-4 h-4 bg-white/50 rounded-full transition-transform ${
                      item.checked ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </div>
                <span className="text-sm text-blaze-text-muted">{item.label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Data Management */}
        <div className="bg-blaze-surface rounded-xl border border-blaze-border p-5">
          <h3 className="text-sm font-semibold text-blaze-text mb-4">Data Management</h3>
          <div className="flex flex-wrap gap-3">
            <button
              disabled
              className="px-4 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text-muted text-sm cursor-not-allowed"
            >
              Export All Data
            </button>
            <button
              disabled
              className="px-4 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text-muted text-sm cursor-not-allowed"
            >
              Import Data
            </button>
          </div>
        </div>
      </div>
    </AdminPageWrapper>
  );
}
