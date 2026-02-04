import Link from 'next/link';
import { useRouter } from 'next/router';
import { Home, Users, Calendar, BarChart3, Map, MessageCircle } from 'lucide-react';

const navigation = [
  { name: 'Dashboard', href: '/', icon: Home },
  { name: 'Players', href: '/players', icon: Users },
  { name: 'Matches', href: '/matches', icon: Calendar },
  { name: 'Stats', href: '/stats', icon: BarChart3 },
  { name: 'Heat Map', href: '/heatmap', icon: Map },
  { name: 'Coach AI', href: '/coach', icon: MessageCircle },
];

export default function Layout({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className="fixed inset-y-0 left-0 w-64 bg-white shadow-lg">
        <div className="flex items-center justify-center h-16 bg-green-600">
          <span className="text-xl font-bold text-white">Soccer Analytics</span>
        </div>
        <nav className="mt-6">
          {navigation.map((item) => {
            const isActive = router.pathname === item.href;
            return (
              <Link
                key={item.name}
                href={item.href}
                className={`flex items-center px-6 py-3 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-green-50 text-green-600 border-r-4 border-green-600'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                }`}
              >
                <item.icon className="w-5 h-5 mr-3" />
                {item.name}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Main content */}
      <main className="ml-64 p-8">
        {children}
      </main>
    </div>
  );
}
