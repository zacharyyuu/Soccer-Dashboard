import AdminPageWrapper from '@/components/admin/AdminPageWrapper';
import { BarChart3, Eye, AlertCircle, Clock, Construction } from 'lucide-react';

const placeholderCards = [
  { title: 'Page Views', value: '--', icon: Eye, color: 'text-blaze-blue', bg: 'bg-blaze-blue/15' },
  { title: 'Feature Usage', value: '--', icon: BarChart3, color: 'text-blaze-green', bg: 'bg-blaze-green/15' },
  { title: 'Error Rates', value: '--', icon: AlertCircle, color: 'text-red-400', bg: 'bg-red-500/15' },
  { title: 'Response Times', value: '--', icon: Clock, color: 'text-yellow-400', bg: 'bg-yellow-500/15' },
];

export default function AnalyticsPage() {
  return (
    <AdminPageWrapper title="Analytics" subtitle="App usage and performance metrics">
      {/* Coming Soon Banner */}
      <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-xl p-4 mb-6 flex items-center gap-3">
        <Construction className="w-5 h-5 text-yellow-400 flex-shrink-0" />
        <div>
          <p className="text-sm font-medium text-yellow-400">Coming Soon</p>
          <p className="text-xs text-blaze-text-secondary">
            The analytics data pipeline is not yet connected. These metrics will be populated once event tracking is enabled.
          </p>
        </div>
      </div>

      {/* Placeholder Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {placeholderCards.map((card) => (
          <div
            key={card.title}
            className="bg-blaze-surface rounded-xl border border-blaze-border p-5"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium text-blaze-text-secondary uppercase tracking-wider">
                {card.title}
              </span>
              <div className={`w-8 h-8 rounded-lg ${card.bg} flex items-center justify-center`}>
                <card.icon className={`w-4 h-4 ${card.color}`} />
              </div>
            </div>
            <p className="text-2xl font-bold text-blaze-text-muted">{card.value}</p>
          </div>
        ))}
      </div>

      {/* Placeholder Chart Areas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-blaze-surface rounded-xl border border-blaze-border p-5">
          <h3 className="text-sm font-semibold text-blaze-text mb-4">Page Views Over Time</h3>
          <div className="h-[220px] flex items-center justify-center text-blaze-text-muted text-sm">
            No data available yet
          </div>
        </div>
        <div className="bg-blaze-surface rounded-xl border border-blaze-border p-5">
          <h3 className="text-sm font-semibold text-blaze-text mb-4">Feature Usage Breakdown</h3>
          <div className="h-[220px] flex items-center justify-center text-blaze-text-muted text-sm">
            No data available yet
          </div>
        </div>
      </div>
    </AdminPageWrapper>
  );
}
