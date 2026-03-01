import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useAuth } from '@/contexts/AuthContext';
import NotificationBell from '../NotificationBell';
import {
  LayoutDashboard,
  Users,
  UsersRound,
  Calendar,
  Bell,
  MessageSquare,
  Shield,
  BarChart3,
  Settings,
  Eye,
  User,
  LogOut,
} from 'lucide-react';

const adminNav = [
  { name: 'Dashboard', href: '/admin', icon: LayoutDashboard },
  { name: 'User Management', href: '/admin/users', icon: Users },
  { name: 'Teams & Leagues', href: '/admin/teams', icon: UsersRound },
  { name: 'Fixtures', href: '/admin/fixtures', icon: Calendar },
  { name: 'Notifications', href: '/admin/notifications', icon: Bell },
  { name: 'Feedback', href: '/admin/feedback', icon: MessageSquare },
  { name: 'Roles & Permissions', href: '/admin/roles', icon: Shield },
  { name: 'Analytics', href: '/admin/analytics', icon: BarChart3 },
  { name: 'Settings', href: '/admin/settings', icon: Settings },
];

function getRoleBadgeColor(role: string) {
  switch (role) {
    case 'admin':
      return 'bg-purple-500/20 text-purple-400 border border-purple-500/30';
    case 'coach':
      return 'bg-blaze-blue/20 text-blaze-blue border border-blaze-blue/30';
    case 'player':
      return 'bg-blaze-green/20 text-blaze-green border border-blaze-green/30';
    default:
      return 'bg-gray-500/20 text-gray-400 border border-gray-500/30';
  }
}

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, isAdmin, isLoading, logout } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAdmin) {
      router.push('/');
    }
  }, [isLoading, isAdmin, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-blaze-bg flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blaze-blue" />
      </div>
    );
  }

  if (!isAdmin) {
    return null;
  }

  return (
    <div className="min-h-screen bg-blaze-bg">
      {/* Admin Sidebar */}
      <aside className="fixed inset-y-0 left-0 w-64 bg-blaze-surface border-r border-blaze-border flex flex-col">
        {/* Logo area */}
        <div className="flex items-center gap-2 h-16 px-5 border-b border-blaze-border">
          <Shield className="w-7 h-7 text-purple-400" />
          <span className="text-lg font-bold text-blaze-text">Admin Panel</span>
        </div>

        {/* Navigation */}
        <nav className="flex-1 mt-4 overflow-y-auto px-3">
          {adminNav.map((item) => {
            const isActive =
              item.href === '/admin'
                ? router.pathname === '/admin'
                : router.pathname.startsWith(item.href);

            return (
              <Link
                key={item.name}
                href={item.href}
                className={`flex items-center px-4 py-3 mb-1 text-sm font-medium rounded-lg transition-all duration-200 ${
                  isActive
                    ? 'bg-purple-500/20 text-purple-400 border-l-2 border-purple-400'
                    : 'text-blaze-text-secondary hover:bg-blaze-surface-light hover:text-blaze-text'
                }`}
              >
                <item.icon className={`w-5 h-5 mr-3 ${isActive ? 'text-purple-400' : ''}`} />
                {item.name}
              </Link>
            );
          })}
        </nav>

        {/* View as role */}
        <div className="px-3 pb-2 space-y-1">
          <p className="px-4 pb-1 text-xs font-medium text-blaze-text-muted uppercase tracking-wider">View as</p>
          <Link
            href="/"
            className="flex items-center gap-2 w-full px-4 py-2 text-sm font-medium text-blaze-text-secondary hover:text-blaze-blue hover:bg-blaze-blue/10 rounded-lg transition-all duration-200"
          >
            <Eye className="w-4 h-4" />
            Coach
          </Link>
          <Link
            href="/"
            className="flex items-center gap-2 w-full px-4 py-2 text-sm font-medium text-blaze-text-secondary hover:text-blaze-green hover:bg-blaze-green/10 rounded-lg transition-all duration-200"
          >
            <Eye className="w-4 h-4" />
            Player
          </Link>
          <Link
            href="/"
            className="flex items-center gap-2 w-full px-4 py-2 text-sm font-medium text-blaze-text-secondary hover:text-orange-400 hover:bg-orange-500/10 rounded-lg transition-all duration-200"
          >
            <Eye className="w-4 h-4" />
            Analyst
          </Link>
        </div>

        {/* User profile section */}
        {user && (
          <div className="border-t border-blaze-border p-4">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-purple-700 flex items-center justify-center">
                <User className="w-5 h-5 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-blaze-text truncate">{user.name}</p>
                <span
                  className={`inline-block px-2 py-0.5 text-xs font-medium rounded-full ${getRoleBadgeColor(
                    user.role
                  )}`}
                >
                  {user.role}
                </span>
              </div>
            </div>
            <button
              onClick={logout}
              className="flex items-center gap-2 w-full px-3 py-2 text-sm text-blaze-text-secondary hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all duration-200"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          </div>
        )}
      </aside>

      {/* Main content */}
      <main className="ml-64 min-h-screen">
        {/* Top bar */}
        <div className="flex items-center justify-end px-8 py-3 border-b border-blaze-border bg-blaze-surface/50">
          <NotificationBell />
        </div>
        <div className="p-8">{children}</div>
      </main>
    </div>
  );
}
