import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { UserPlus, AlertCircle, CheckCircle, Plus, X, Users, User } from 'lucide-react';

type RegistrationType = 'player' | 'coach';

export default function RegisterPage() {
  const [registrationType, setRegistrationType] = useState<RegistrationType>('player');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [teamCodes, setTeamCodes] = useState<string[]>(['']);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { isAuthenticated, signUp } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isAuthenticated) {
      router.push('/');
    }
  }, [isAuthenticated, router]);

  const addTeamCodeField = () => {
    if (teamCodes.length < 5) {
      setTeamCodes([...teamCodes, '']);
    }
  };

  const removeTeamCodeField = (index: number) => {
    if (teamCodes.length > 1) {
      setTeamCodes(teamCodes.filter((_, i) => i !== index));
    }
  };

  const updateTeamCode = (index: number, value: string) => {
    const updated = [...teamCodes];
    updated[index] = value.toUpperCase();
    setTeamCodes(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      setIsLoading(false);
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      setIsLoading(false);
      return;
    }

    // Filter out empty team codes
    const validCodes = teamCodes.filter(code => code.trim().length > 0);

    // Coaches must have at least one team code
    if (registrationType === 'coach' && validCodes.length === 0) {
      setError('Coaches must enter at least one team code to access team data');
      setIsLoading(false);
      return;
    }

    try {
      await signUp({
        name,
        email,
        password,
        requestedRole: registrationType,
        teamCodes: validCodes.length > 0 ? validCodes : undefined,
      });
      setSuccess(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Registration failed';
      // Friendly Firebase error messages
      if (message.includes('email-already-in-use')) {
        setError('An account with this email already exists');
      } else if (message.includes('weak-password')) {
        setError('Password is too weak. Use at least 6 characters.');
      } else if (message.includes('invalid-email')) {
        setError('Please enter a valid email address');
      } else {
        setError(message);
      }
    } finally {
      setIsLoading(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-600 to-green-800 flex items-center justify-center p-4">
        <div className="bg-blaze-surface rounded-2xl shadow-xl w-full max-w-md p-8 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-blaze-green/20 rounded-full mb-4">
            <CheckCircle className="w-8 h-8 text-blaze-green" />
          </div>
          <h1 className="text-2xl font-bold text-blaze-text mb-2">Registration Submitted!</h1>
          <p className="text-blaze-text-secondary mb-6">
            Your account has been created and is pending approval. Once an admin approves your account, you can sign in with your email and password.
          </p>
          <Link
            href="/login"
            className="inline-block py-3 px-6 bg-blaze-blue text-white font-medium rounded-lg hover:bg-blaze-blue-light transition-colors"
          >
            Back to Login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-600 to-green-800 flex items-center justify-center p-4">
      <div className="bg-blaze-surface rounded-2xl shadow-xl w-full max-w-md p-8">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-blaze-green/20 rounded-full mb-4">
            <UserPlus className="w-8 h-8 text-blaze-green" />
          </div>
          <h1 className="text-2xl font-bold text-blaze-text">Registration</h1>
          <p className="text-blaze-text-secondary mt-2">Register to access soccer analytics</p>
        </div>

        {/* Role Selection */}
        <div className="flex gap-3 mb-6">
          <button
            type="button"
            onClick={() => setRegistrationType('player')}
            className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-lg border-2 transition-colors ${
              registrationType === 'player'
                ? 'border-blaze-blue bg-blaze-green/10 text-blaze-green'
                : 'border-blaze-border text-blaze-text-secondary hover:border-blaze-border'
            }`}
          >
            <User className="w-5 h-5" />
            <span className="font-medium">Player</span>
          </button>
          <button
            type="button"
            onClick={() => setRegistrationType('coach')}
            className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-lg border-2 transition-colors ${
              registrationType === 'coach'
                ? 'border-blue-600 bg-blaze-blue/10 text-blaze-blue'
                : 'border-blaze-border text-blaze-text-secondary hover:border-blaze-border'
            }`}
          >
            <Users className="w-5 h-5" />
            <span className="font-medium">Coach</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="flex items-center gap-2 text-red-600 bg-red-500/10 p-3 border border-red-500/30 rounded-lg">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <span className="text-sm">{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="name" className="block text-sm font-medium text-blaze-text-secondary mb-1">
              Full Name *
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue focus:border-green-500"
              placeholder="Enter your full name"
              required
            />
          </div>

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-blaze-text-secondary mb-1">
              Email *
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue focus:border-green-500"
              placeholder="your.email@example.com"
              required
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-blaze-text-secondary mb-1">
              Password *
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue focus:border-green-500"
              placeholder="At least 6 characters"
              minLength={6}
              required
            />
          </div>

          <div>
            <label htmlFor="confirmPassword" className="block text-sm font-medium text-blaze-text-secondary mb-1">
              Confirm Password *
            </label>
            <input
              id="confirmPassword"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-4 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue focus:border-green-500"
              placeholder="Re-enter your password"
              minLength={6}
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
              Team Codes {registrationType === 'coach' && <span className="text-red-500">*</span>}
            </label>
            <p className="text-xs text-blaze-text-secondary mb-2">
              {registrationType === 'coach'
                ? 'Enter team codes to access team data (required for coaches)'
                : 'Enter team codes provided by your coach/admin to join teams'}
            </p>
            <div className="space-y-2">
              {teamCodes.map((code, index) => (
                <div key={index} className="flex gap-2">
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => updateTeamCode(index, e.target.value)}
                    maxLength={6}
                    className="flex-1 px-4 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue focus:border-green-500 uppercase tracking-widest text-center font-mono"
                    placeholder="XXXXXX"
                  />
                  {teamCodes.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeTeamCodeField(index)}
                      className="p-2 text-blaze-text-muted hover:text-red-600 transition-colors"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {teamCodes.length < 5 && (
              <button
                type="button"
                onClick={addTeamCodeField}
                className="mt-2 flex items-center text-sm text-blaze-green hover:text-green-700"
              >
                <Plus className="w-4 h-4 mr-1" />
                Add another team
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={!name || !email || !password || !confirmPassword || isLoading}
            className="w-full py-3 px-4 bg-blaze-blue text-white font-medium rounded-lg hover:bg-blaze-blue-light focus:outline-none focus:ring-2 focus:ring-blaze-blue focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors mt-6"
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <span className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></span>
                Registering...
              </span>
            ) : (
              'Register'
            )}
          </button>
        </form>

        <div className="mt-6 pt-6 border-t border-blaze-border text-center">
          <p className="text-blaze-text-secondary">
            Already have an account?{' '}
            <Link href="/login" className="text-blaze-green hover:text-green-700 font-medium">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
