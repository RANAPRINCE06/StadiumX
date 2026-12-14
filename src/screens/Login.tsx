import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BadgeInfo,
  Box,
  CheckCircle2,
  Eye,
  EyeOff,
  Key,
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

  const [email, setEmail] = useState('admin@stadiumx.com');
  const [password, setPassword] = useState('stadiumx123');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [activeTab, setActiveTab] = useState<'admin' | 'vip' | 'user'>('admin');

  const isDev = import.meta.env.DEV;

  const handleGoogleLogin = async () => {
    try {
      setIsLoading(true);
      setError('');
      setSuccessMessage('');
      await signInWithGoogle();
      onLogin();
    } catch (err: unknown) {
      console.error('[StadiumX Auth] Google Sign-In failed:', err);
      // Explicit error display - never fall back to silent anonymous auth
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
      // Explicit error display - never fall back to silent anonymous auth
      setError(getAuthErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  const setDemoCredentials = (role: 'admin' | 'vip' | 'user') => {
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
    <div className="flex w-full min-h-screen relative overflow-hidden bg-midnight text-text-primary">
      {/* Left Brand Showcase: Interactive 3D Stadium Identity */}
      <div className="hidden lg:flex lg:w-7/12 lg:min-h-screen lg:flex-col lg:justify-between p-10 xl:p-14 relative z-10 overflow-hidden bg-midnight sx-floodlight-bg border-r border-[rgba(130,144,168,0.16)]">
        <div
          className="pointer-events-none absolute inset-0 sx-grid-backdrop opacity-40"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <StadiumXLogo
            variant="compact"
            size="md"
            subtitle="Beyond the Stadium. Into the Experience."
          />
          <StatusBadge tone="info" icon={<Box className="w-3 h-3" aria-hidden="true" />}>
            3D Stadium Digital Twin
          </StatusBadge>
        </div>

        <div className="relative z-10 flex flex-col items-center justify-center my-auto py-8 space-y-6">
          <StadiumXLogo
            variant="full"
            size="xl"
            showWordmark={false}
            imageClassName="w-full max-w-[500px] h-auto drop-shadow-[0_24px_48px_rgba(0,217,255,0.18)]"
          />
          <div className="text-center max-w-xl space-y-2">
            <h1 className="font-headline text-3xl xl:text-4xl font-bold tracking-tight text-text-primary">
              Step inside real cricket stadiums before matchday
            </h1>
            <p className="text-sm text-text-secondary leading-relaxed">
              Explore 3D stadium architecture, preview spectator-eye sightlines from individual seats, and follow verified gate-to-seat indoor wayfinding.
            </p>
          </div>
        </div>

        <SurfaceCard tone="default" padding="sm" className="relative z-10 max-w-lg">
          <div className="flex items-center gap-3">
            <span className="h-2.5 w-2.5 rounded-full bg-[#16C784] shrink-0" aria-hidden="true" />
            <span className="font-mono text-xs text-text-secondary">
              Firebase Authentication • Spring Boot Role Authority
            </span>
          </div>
        </SurfaceCard>
      </div>

      {/* Right Authentication Panel */}
      <div className="relative w-full lg:w-5/12 flex flex-col justify-center items-center p-6 sm:p-10 z-20 min-h-screen bg-[#080D18] overflow-y-auto">
        <div className="mb-6 flex flex-col items-center text-center lg:hidden space-y-2">
          <StadiumXLogo
            variant="full"
            size="lg"
            showWordmark={false}
            imageClassName="w-52 h-auto"
          />
          <p className="text-text-secondary font-mono text-[11px] uppercase tracking-[0.16em]">
            Beyond the Stadium. Into the Experience.
          </p>
        </div>

        <SurfaceCard tone="elevated" padding="lg" className="w-full max-w-md space-y-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3">
              <StadiumXLogo variant="icon" size="sm" decorative />
              <h2 className="font-headline text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">
                {authMode === 'login'
                  ? 'Sign in to StadiumX'
                  : authMode === 'register'
                    ? 'Create Account'
                    : 'Reset Password'}
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-text-secondary">
              {authMode === 'login'
                ? 'Access 3D stadium bowls, seat views, and matchday passes.'
                : authMode === 'register'
                  ? 'Register your supporter profile to save passes and orders.'
                  : 'Enter your email address to receive a reset link.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 bg-[#FF5D73]/12 border border-[#FF5D73]/40 rounded-xl text-[#FFD7DD] text-xs sm:text-sm flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#FF5D73]" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="p-3.5 bg-[#16C784]/12 border border-[#16C784]/40 rounded-xl text-[#D6FAEC] text-xs sm:text-sm flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-[#16C784]" aria-hidden="true" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Development Quick-Fill Credentials (Strictly hidden in production) */}
          {isDev && authMode === 'login' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold uppercase tracking-wider text-text-secondary">
                  Dev Quick-Fill
                </span>
                <span className="font-mono text-[#00D9FF]">Local Only</span>
              </div>
              <div className="flex p-1 bg-surface-primary rounded-xl border border-[rgba(130,144,168,0.18)] gap-1">
                <button
                  type="button"
                  onClick={() => setDemoCredentials('admin')}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    activeTab === 'admin'
                      ? 'bg-[#00D9FF] text-[#080D18]'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Admin
                </button>
                <button
                  type="button"
                  onClick={() => setDemoCredentials('vip')}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    activeTab === 'vip'
                      ? 'bg-[#FFB547] text-[#080D18]'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  VIP Staff
                </button>
                <button
                  type="button"
                  onClick={() => setDemoCredentials('user')}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    activeTab === 'user'
                      ? 'bg-text-primary text-[#080D18]'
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
                  className="w-full min-h-10 bg-surface-primary border border-[rgba(130,144,168,0.24)] text-text-primary rounded-xl py-2.5 px-3.5 text-sm focus:border-[#00D9FF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF]/50"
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
                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-text-secondary group-focus-within:text-[#00D9FF] transition-colors">
                  <BadgeInfo className="w-4 h-4" aria-hidden="true" />
                </span>
                <input
                  id="login-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@stadiumx.com"
                  required
                  className="w-full min-h-10 bg-surface-primary border border-[rgba(130,144,168,0.24)] text-text-primary rounded-xl py-2.5 pl-10 pr-4 text-sm focus:border-[#00D9FF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF]/50"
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
                      className="text-xs text-[#00D9FF] hover:underline font-medium"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative group">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-text-secondary group-focus-within:text-[#00D9FF] transition-colors">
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
                    className="w-full min-h-10 bg-surface-primary border border-[rgba(130,144,168,0.24)] text-text-primary rounded-xl py-2.5 pl-10 pr-10 text-sm focus:border-[#00D9FF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF]/50"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-text-secondary hover:text-text-primary transition-colors focus:outline-none focus-visible:text-[#00D9FF]"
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

          {/* Mode Switcher */}
          <div className="text-center text-xs text-text-secondary">
            {authMode === 'login' && (
              <p>
                Don&apos;t have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setError('');
                    setSuccessMessage('');
                  }}
                  className="text-[#00D9FF] font-semibold hover:underline"
                >
                  Create one now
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
                  className="text-[#00D9FF] font-semibold hover:underline"
                >
                  Sign in here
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
                  className="text-[#00D9FF] font-semibold hover:underline"
                >
                  Return to login
                </button>
              </p>
            )}
          </div>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[rgba(130,144,168,0.18)]" />
            <span className="flex-shrink-0 mx-3 font-mono text-[10px] uppercase tracking-widest text-text-secondary">
              Or Continue With
            </span>
            <div className="flex-grow border-t border-[rgba(130,144,168,0.18)]" />
          </div>

          <Button
            type="button"
            variant="secondary"
            size="md"
            fullWidth
            disabled={isLoading}
            onClick={handleGoogleLogin}
            leftIcon={
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 text-[#00D9FF]" aria-hidden="true">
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
