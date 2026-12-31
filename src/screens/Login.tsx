import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BadgeInfo,
  Box,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  Key,
  Sparkles,
} from 'lucide-react';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import { Button, StatusBadge, SurfaceCard } from '@/shared/components/ui';
import {
  getAuthErrorMessage,
  loginWithEmail,
  registerWithEmail,
  resetPassword,
  signInWithGoogle,
} from '@/shared/lib/firebase';

interface LoginProps {
  onLogin: () => void;
}

type AuthMode = 'login' | 'register' | 'forgot_password';

export default function Login({ onLogin }: LoginProps) {
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const isDev = import.meta.env.DEV;

  const [email, setEmail] = useState(isDev ? 'admin@stadiumx.com' : '');
  const [password, setPassword] = useState(isDev ? 'stadiumx123' : '');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [activeTab, setActiveTab] = useState<'admin' | 'vip' | 'user'>('admin');

  const handleGoogleLogin = async () => {
    try {
      setIsLoading(true);
      setError('');
      setSuccessMessage('');
      await signInWithGoogle();
      onLogin();
    } catch (err: unknown) {
      console.error('[StadiumX Auth] Google Sign-In failed:', err);
      setError(getAuthErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    setSuccessMessage('');

    try {
      if (authMode === 'login') {
        await loginWithEmail(email, password);
        onLogin();
      } else if (authMode === 'register') {
        if (password.length < 6) {
          setError('Password must be at least 6 characters long.');
          setIsLoading(false);
          return;
        }
        await registerWithEmail(email, password, displayName);
        onLogin();
      } else if (authMode === 'forgot_password') {
        await resetPassword(email);
        setSuccessMessage('Password reset link has been dispatched to your email.');
      }
    } catch (err: unknown) {
      console.error('[StadiumX Auth] Manual auth failed:', err);
      setError(getAuthErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  const setDemoCredentials = (role: 'admin' | 'vip' | 'user') => {
    if (!isDev) return;
    setActiveTab(role);
    if (role === 'admin') {
      setEmail('admin@stadiumx.com');
      setPassword('stadiumx123');
    } else if (role === 'vip') {
      setEmail('vip@stadiumx.com');
      setPassword('vip12345');
    } else {
      setEmail('customer@stadiumx.com');
      setPassword('customer123');
    }
  };

  return (
    <div className="flex w-full min-h-screen relative overflow-hidden bg-[#050608] text-text-primary">
      {/* Left Architectural Stadium Showcase — Dedicated Home for the Large StadiumX Logo */}
      <div className="hidden lg:flex lg:w-7/12 lg:min-h-screen lg:flex-col lg:justify-between p-12 xl:p-16 relative z-10 overflow-hidden border-r border-white/[0.08]">
        <img
          src="/assets/stadium-hero-night.jpg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-25 scale-105"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#050608] via-[#050608]/85 to-[#061812]/80"
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <StatusBadge tone="success" dot icon={<Box className="w-3 h-3" aria-hidden="true" />}>
            Interactive 3D Stadium Ecosystem
          </StatusBadge>
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-text-secondary">
            Cricket-First Architecture
          </span>
        </div>

        <div className="relative z-10 flex flex-col items-center justify-center my-auto py-8 space-y-8 text-center">
          <StadiumXLogo
            variant="full"
            size="xl"
            showWordmark={false}
            imageClassName="w-full max-w-[460px] h-auto drop-shadow-[0_30px_60px_rgba(16,185,129,0.25)]"
          />

          <div className="max-w-xl space-y-3">
            <h1 className="font-headline text-3xl xl:text-5xl font-bold tracking-[-0.03em] text-text-primary leading-[1.08]">
              Step inside real cricket arenas before first ball
            </h1>
            <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
              Orbit full 3D stadium bowls, inspect spectator-eye sightlines from individual seats, and navigate verified gate-to-seat concourse routes.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-text-secondary">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.04] border border-white/[0.09] px-3.5 py-1.5">
              <Eye className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
              Spectator Eye View
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.04] border border-white/[0.09] px-3.5 py-1.5">
              <Compass className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
              Gate Wayfinding
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.04] border border-white/[0.09] px-3.5 py-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
              Matchday Wallet
            </span>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-text-secondary border-t border-white/[0.08] pt-5">
          <span>Firebase Auth &amp; Verified Spring Role Authority</span>
          <span className="font-mono text-[#6EE7B7]">v2.0 Obsidian Engine</span>
        </div>
      </div>

      {/* Right Authentication Console */}
      <div className="relative w-full lg:w-5/12 flex flex-col justify-center items-center p-6 sm:p-10 z-20 min-h-screen bg-[#050608] overflow-y-auto">
        <div className="mb-8 flex flex-col items-center text-center lg:hidden space-y-3">
          <StadiumXLogo
            variant="full"
            size="lg"
            showWordmark={false}
            imageClassName="w-56 h-auto"
          />
          <p className="text-text-secondary font-mono text-[11px] uppercase tracking-[0.18em]">
            Beyond the Stadium. Into the Experience.
          </p>
        </div>

        <SurfaceCard tone="elevated" padding="lg" className="w-full max-w-md space-y-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <StadiumXLogo variant="icon" size="xs" decorative />
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#34D399] font-semibold">
                StadiumX Access
              </span>
            </div>
            <h2 className="font-headline text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">
              {authMode === 'login'
                ? 'Sign in to StadiumX'
                : authMode === 'register'
                  ? 'Create supporter profile'
                  : 'Reset password'}
            </h2>
            <p className="text-xs sm:text-sm text-text-secondary">
              {authMode === 'login'
                ? 'Sign in to open the 3D stadium viewer, seat sightlines, and your ticket wallet.'
                : authMode === 'register'
                  ? 'Register your StadiumX account for persisted match passes and matchday navigation.'
                  : 'Enter your email address to receive a password reset link.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 bg-[#F43F5E]/12 border border-[#F43F5E]/40 rounded-2xl text-[#FFE4E6] text-xs sm:text-sm flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#F43F5E]" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="p-3.5 bg-[#10B981]/12 border border-[#10B981]/40 rounded-2xl text-[#D1FAE5] text-xs sm:text-sm flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-[#34D399]" aria-hidden="true" />
              <span>{successMessage}</span>
            </div>
          )}

          {isDev && authMode === 'login' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold uppercase tracking-wider text-text-secondary">
                  Dev Quick-Fill
                </span>
                <span className="font-mono text-[#34D399]">Local Only</span>
              </div>
              <div className="flex p-1 bg-[#080A0F] rounded-full border border-white/[0.08] gap-1">
                <button
                  type="button"
                  onClick={() => setDemoCredentials('admin')}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                    activeTab === 'admin'
                      ? 'bg-[#10B981] text-[#03140D]'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Admin
                </button>
                <button
                  type="button"
                  onClick={() => setDemoCredentials('vip')}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                    activeTab === 'vip'
                      ? 'bg-[#F59E0B] text-[#1A1002]'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  VIP Staff
                </button>
                <button
                  type="button"
                  onClick={() => setDemoCredentials('user')}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                    activeTab === 'user'
                      ? 'bg-text-primary text-[#050608]'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Customer
                </button>
              </div>
            </div>
          )}

          <form className="space-y-4" onSubmit={handleManualSubmit}>
            {authMode === 'register' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="login-display-name"
                  className="block text-xs font-medium text-text-secondary"
                >
                  Display Name
                </label>
                <input
                  id="login-display-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Supporter Name"
                  className="w-full min-h-10 bg-[#080A0F] border border-white/[0.12] text-text-primary rounded-2xl py-2.5 px-4 text-sm focus:border-[#10B981] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]/50"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block text-xs font-medium text-text-secondary"
              >
                Email Address
              </label>
              <div className="relative group">
                <span className="absolute inset-y-0 left-0 flex items-center pl-4 text-text-secondary group-focus-within:text-[#34D399] transition-colors">
                  <BadgeInfo className="w-4 h-4" aria-hidden="true" />
                </span>
                <input
                  id="login-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@stadiumx.com"
                  required
                  className="w-full min-h-10 bg-[#080A0F] border border-white/[0.12] text-text-primary rounded-2xl py-2.5 pl-11 pr-4 text-sm focus:border-[#10B981] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]/50"
                />
              </div>
            </div>

            {authMode !== 'forgot_password' && (
              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-medium text-text-secondary"
                  >
                    Password
                  </label>
                  {authMode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('forgot_password');
                        setError('');
                        setSuccessMessage('');
                      }}
                      className="text-xs text-[#34D399] hover:underline font-medium"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative group">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-4 text-text-secondary group-focus-within:text-[#34D399] transition-colors">
                    <Key className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    minLength={6}
                    className="w-full min-h-10 bg-[#080A0F] border border-white/[0.12] text-text-primary rounded-2xl py-2.5 pl-11 pr-11 text-sm focus:border-[#10B981] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]/50"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute inset-y-0 right-0 flex items-center pr-4 text-text-secondary hover:text-text-primary transition-colors focus:outline-none focus-visible:text-[#34D399]"
                  >
                    {showPassword ? (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              loading={isLoading}
              rightIcon={!isLoading ? <ArrowRight className="w-4 h-4" aria-hidden="true" /> : undefined}
            >
              {isLoading
                ? 'Processing...'
                : authMode === 'login'
                  ? 'Sign In'
                  : authMode === 'register'
                    ? 'Register Account'
                    : 'Send Reset Link'}
            </Button>
          </form>

          <div className="text-center text-xs text-text-secondary">
            {authMode === 'login' && (
              <p>
                New to StadiumX?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setEmail('');
                    setPassword('');
                    setError('');
                    setSuccessMessage('');
                  }}
                  className="text-[#34D399] font-semibold hover:underline"
                >
                  Create an account
                </button>
              </p>
            )}
            {authMode === 'register' && (
              <p>
                Already registered?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setError('');
                    setSuccessMessage('');
                  }}
                  className="text-[#34D399] font-semibold hover:underline"
                >
                  Sign in
                </button>
              </p>
            )}
            {authMode === 'forgot_password' && (
              <p>
                Remember your credentials?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setError('');
                    setSuccessMessage('');
                  }}
                  className="text-[#34D399] font-semibold hover:underline"
                >
                  Return to login
                </button>
              </p>
            )}
          </div>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-white/[0.1]" />
            <span className="flex-shrink-0 mx-3 font-mono text-[10px] uppercase tracking-widest text-text-secondary">
              Or Continue With
            </span>
            <div className="flex-grow border-t border-white/[0.1]" />
          </div>

          <Button
            type="button"
            variant="secondary"
            size="md"
            fullWidth
            disabled={isLoading}
            onClick={handleGoogleLogin}
            leftIcon={
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 text-[#34D399]" aria-hidden="true">
                <path d="M12.545,10.239v3.821h5.445c-0.712,2.315-2.647,3.972-5.445,3.972c-3.332,0-6.033-2.701-6.033-6.032s2.701-6.032,6.033-6.032c1.498,0,2.866,0.549,3.921,1.453l2.814-2.814C17.503,2.988,15.139,2,12.545,2C7.021,2,2.543,6.477,2.543,12s4.478,10,10.002,10c8.396,0,10.249-7.85,9.426-11.748L12.545,10.239z" />
              </svg>
            }
          >
            {isLoading ? 'Connecting...' : 'Google Account'}
          </Button>
        </SurfaceCard>
      </div>
    </div>
  );
}
