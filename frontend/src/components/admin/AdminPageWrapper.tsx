import Link from 'next/link';
import { useRouter } from 'next/router';
import { ChevronRight } from 'lucide-react';

interface AdminPageWrapperProps {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
}

function Breadcrumb() {
  const router = useRouter();
  const segments = router.pathname.split('/').filter(Boolean);

  return (
    <nav className="flex items-center gap-1 text-sm mb-4">
      {segments.map((segment, index) => {
        const href = '/' + segments.slice(0, index + 1).join('/');
        const label = segment.charAt(0).toUpperCase() + segment.slice(1);
        const isLast = index === segments.length - 1;

        return (
          <span key={href} className="flex items-center gap-1">
            {index > 0 && (
              <ChevronRight className="w-3 h-3 text-blaze-text-muted" />
            )}
            {isLast ? (
              <span className="text-blaze-text font-medium">{label}</span>
            ) : (
              <Link
                href={href}
                className="text-blaze-text-secondary hover:text-blaze-text transition-colors"
              >
                {label}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}

export default function AdminPageWrapper({ children, title, subtitle }: AdminPageWrapperProps) {
  return (
    <div className="max-w-7xl mx-auto">
      <Breadcrumb />
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-blaze-text">{title}</h1>
        {subtitle && (
          <p className="text-blaze-text-secondary mt-1">{subtitle}</p>
        )}
      </div>
      <div>{children}</div>
    </div>
  );
}
