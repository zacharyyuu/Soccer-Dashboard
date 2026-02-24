import Link from 'next/link';
import { useRouter } from 'next/router';
import {
  LayoutDashboard,
  Users,
  UsersRound,
  Calendar,
  Trophy,
  Bell,
  MessageSquare,
  Shield,
} from 'lucide-react';

const adminNav = [
  { name: 'Overview', href: '/admin', icon: LayoutDashboard },
  { name: 'Users', href: '/admin/users', icon: Users },
  { name: 'Teams', href: '/admin/teams', icon: UsersRound },
  { name: 'Fixtures', href: '/admin/fixtures', icon: Calendar },
  { name: 'Matches', href: '/admin/matches', icon: Trophy },
  { name: 'Notifications', href: '/admin/notifications', icon: Bell },
  { name: 'Feedback', href: '/admin/feedback', icon: MessageSquare },
  { name: 'Roles', href: '/admin/roles', icon: Shield },
];

export default function AdminSubNav() {
  const router = useRouter();

  return (
    <nav className="border-b border-blaze-border overflow-x-auto">
      <div className="flex min-w-max">
        {adminNav.map((item) => {
          const isActive =
            item.href === '/admin'
              ? router.pathname === '/admin'
              : router.pathname.startsWith(item.href);

          return (
            <Link
              key={item.name}
              href={item.href}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                isActive
                  ? 'border-blaze-blue text-blaze-blue'
                  : 'border-transparent text-blaze-text-secondary hover:text-blaze-text'
              }`}
            >
              <item.icon className="w-4 h-4" />
              {item.name}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
