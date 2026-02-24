import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { KeyRound, AlertCircle, Mail } from 'lucide-react';

// Custom Fire/Blaze Icon Component
function BlazeIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="fireGradientLogin" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FF6B35" />
          <stop offset="50%" stopColor="#FF8C00" />
          <stop offset="100%" stopColor="#FFD700" />
        </linearGradient>
      </defs>
      <path
        d="M12 2C12 2 8 6 8 10C8 12 9 14 10 15C9 14 8 12.5 8 11C8 9.5 9 8 10 7C10 9 11 11 12 12C13 11 14 9 14 7C15 8 16 9.5 16 11C16 12.5 15 14 14 15C15 14 16 12 16 10C16 6 12 2 12 2Z"
        fill="url(#fireGradientLogin)"
      />
      <path
        d="M12 22C8 22 5 19 5 15C5 12 7 9 9 7C9 10 10 12 12 14C14 12 15 10 15 7C17 9 19 12 19 15C19 19 16 22 12 22Z"
        fill="url(#fireGradientLogin)"
        opacity="0.8"
      />
    </svg>
  );
}

type LoginMode = 'email' | 'accessCode';

export default function LoginPage() {
  const [loginMode, setLoginMode] = useState<LoginMode>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { loginWithEmail, loginWithAccessCode, isAuthenticated } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isAuthenticated) {
      router.push('/');
    }
  }, [isAuthenticated, router]);

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      await loginWithEmail(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAccessCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      await loginWithAccessCode(accessCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-blaze-bg flex items-center justify-center p-4">
      {/* Background glow effects */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-blaze-blue/20 rounded-full blur-3xl"></div>
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-blaze-green/10 rounded-full blur-3xl"></div>
      </div>

      <div className="relative bg-blaze-surface rounded-2xl border border-blaze-border shadow-2xl w-full max-w-md p-8">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-blaze-orange/20 to-yellow-500/20 rounded-full mb-4 fire-icon">
            <BlazeIcon className="w-12 h-12" />
          </div>
          <h1 className="text-3xl font-bold text-gradient-blaze">Blaze Analytics</h1>
          <p className="text-blaze-text-secondary mt-2">Sign in to continue</p>
        </div>

        {/* Login Mode Toggle */}
        <div className="flex rounded-lg border border-blaze-border mb-6 overflow-hidden">
          <button
            type="button"
            onClick={() => { setLoginMode('email'); setError(''); }}
            className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-medium transition-colors ${
              loginMode === 'email'
                ? 'bg-blaze-blue/20 text-blaze-blue border-r border-blaze-border'
                : 'text-blaze-text-secondary hover:bg-blaze-surface-light border-r border-blaze-border'
            }`}
          >
            <Mail className="w-4 h-4" />
            Email
          </button>
          <button
            type="button"
            onClick={() => { setLoginMode('accessCode'); setError(''); }}
            className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-medium transition-colors ${
              loginMode === 'accessCode'
                ? 'bg-blaze-blue/20 text-blaze-blue'
                : 'text-blaze-text-secondary hover:bg-blaze-surface-light'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            Access Code
          </button>
        </div>

        {error && (
          <div className="flex items-center gap-2 text-red-400 bg-red-500/10 border border-red-500/30 p-3 rounded-lg mb-4">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span className="text-sm">{error}</span>
          </div>
        )}

        {loginMode === 'email' ? (
          <form onSubmit={handleEmailSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-blaze-text-secondary mb-2">
                Email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-3 bg-blaze-surface-light border border-blaze-border rounded-xl text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-blaze-blue transition-all"
                placeholder="your@email.com"
                autoComplete="email"
                autoFocus
                required
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-blaze-text-secondary mb-2">
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 bg-blaze-surface-light border border-blaze-border rounded-xl text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-blaze-blue transition-all"
                placeholder="Enter your password"
                autoComplete="current-password"
                required
              />
            </div>

            <button
              type="submit"
              disabled={!email || !password || isLoading}
              className="w-full py-4 px-4 bg-gradient-to-r from-blaze-blue to-blaze-green text-white font-semibold rounded-xl hover:shadow-glow-blue focus:outline-none focus:ring-2 focus:ring-blaze-blue focus:ring-offset-2 focus:ring-offset-blaze-bg disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              {isLoading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></span>
                  Signing in...
                </span>
              ) : (
                'Sign In'
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleAccessCodeSubmit} className="space-y-6">
            <div>
              <label htmlFor="accessCode" className="block text-sm font-medium text-blaze-text-secondary mb-2">
                Access Code
              </label>
              <input
                id="accessCode"
                type="text"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                className="w-full px-4 py-4 text-center text-2xl font-mono tracking-[0.5em] bg-blaze-surface-light border border-blaze-border rounded-xl text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-blaze-blue uppercase transition-all"
                placeholder="------"
                maxLength={6}
                autoComplete="off"
                autoFocus
              />
            </div>

            <button
              type="submit"
              disabled={accessCode.length !== 6 || isLoading}
              className="w-full py-4 px-4 bg-gradient-to-r from-blaze-blue to-blaze-green text-white font-semibold rounded-xl hover:shadow-glow-blue focus:outline-none focus:ring-2 focus:ring-blaze-blue focus:ring-offset-2 focus:ring-offset-blaze-bg disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              {isLoading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></span>
                  Signing in...
                </span>
              ) : (
                'Sign In'
              )}
            </button>
          </form>
        )}

        <div className="mt-8 pt-6 border-t border-blaze-border text-center">
          <p className="text-blaze-text-secondary">
            New player?{' '}
            <Link href="/register" className="text-blaze-blue hover:text-blaze-blue-light font-medium transition-colors">
              Register here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
