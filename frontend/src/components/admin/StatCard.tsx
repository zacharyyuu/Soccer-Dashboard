interface StatCardProps {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  color?: 'blue' | 'green' | 'purple' | 'yellow' | 'red' | 'orange';
  subtitle?: string;
  onClick?: () => void;
}

const colorMap = {
  blue: {
    bg: 'bg-blaze-blue/15',
    text: 'text-blaze-blue',
    ring: 'ring-blaze-blue/20',
  },
  green: {
    bg: 'bg-blaze-green/15',
    text: 'text-blaze-green',
    ring: 'ring-blaze-green/20',
  },
  purple: {
    bg: 'bg-purple-500/15',
    text: 'text-purple-500',
    ring: 'ring-purple-500/20',
  },
  yellow: {
    bg: 'bg-yellow-500/15',
    text: 'text-yellow-500',
    ring: 'ring-yellow-500/20',
  },
  red: {
    bg: 'bg-red-500/15',
    text: 'text-red-500',
    ring: 'ring-red-500/20',
  },
  orange: {
    bg: 'bg-orange-500/15',
    text: 'text-orange-500',
    ring: 'ring-orange-500/20',
  },
};

export default function StatCard({
  title,
  value,
  icon,
  color = 'blue',
  subtitle,
  onClick,
}: StatCardProps) {
  const colors = colorMap[color];

  return (
    <div
      className={`bg-blaze-surface rounded-xl border border-blaze-border p-5 transition-all duration-200 ${
        onClick
          ? 'cursor-pointer hover:border-blaze-blue/30 hover:shadow-glow-blue hover:-translate-y-0.5'
          : ''
      }`}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      <div className="flex items-center gap-4">
        <div
          className={`flex-shrink-0 w-12 h-12 rounded-full ${colors.bg} ring-1 ${colors.ring} flex items-center justify-center`}
        >
          <div className={colors.text}>{icon}</div>
        </div>
        <div className="min-w-0">
          <p className="text-2xl font-bold text-blaze-text leading-tight">
            {value}
          </p>
          <p className="text-sm text-blaze-text-secondary truncate">{title}</p>
          {subtitle && (
            <p className="text-xs text-blaze-text-muted mt-0.5 truncate">
              {subtitle}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
