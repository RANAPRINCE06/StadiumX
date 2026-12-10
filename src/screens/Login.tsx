import { ArrowRight, EyeOff, Eye, BadgeInfo, Key, UserPlus, LogIn, RefreshCw, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import {
  signInWithGoogle,
  loginWithEmail,
  registerWithEmail,
  resetPassword,
  getAuthErrorMessage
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
    } catch (err: any) {
      console.error('[StadiumX Auth] Google Sign-In failed:', err);
      // Explicit error display - NEVER fall back to silent anonymous auth!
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
    } catch (err: any) {
      console.error('[StadiumX Auth] Manual auth failed:', err);
      // Explicit error display - NEVER fall back to silent anonymous auth!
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
    <div className="flex w-full min-h-screen relative overflow-hidden bg-surface">
      {/* Background Overlay */}
      <div className="absolute inset-0 bg-surface z-0"></div>

      {/* Right Side: 3D Stadium Visual */}
      <div className="hidden lg:flex lg:w-3/5 lg:h-screen lg:flex-col lg:justify-between p-12 xl:p-16 relative z-10 overflow-hidden bg-[#06090f] sx-floodlight-bg border-r border-white/10">
        <div className="pointer-events-none absolute inset-0 sx-grid-backdrop opacity-50" aria-hidden="true" />
        <div className="pointer-events-none absolute top-1/4 left-1/4 w-96 h-96 bg-cyan-500/15 rounded-full blur-[110px]" aria-hidden="true" />
        <div className="pointer-events-none absolute bottom-1/4 right-1/4 w-[420px] h-[420px] bg-sky-500/10 rounded-full blur-[120px]" aria-hidden="true" />

        <div className="relative z-10 flex items-center justify-between">
          <StadiumXLogo
            variant="compact"
            size="md"
            subtitle="SMART STADIUM ECOSYSTEM"
          />
          <span className="rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-300">
            2D / 3D Digital Twin Platform
          </span>
        </div>

        <div className="relative z-10 flex flex-col items-center justify-center my-auto py-6">
          <StadiumXLogo
            variant="full"
            size="xl"
            showWordmark={false}
            imageClassName="w-full max-w-[540px] h-auto drop-shadow-[0_24px_60px_rgba(0,210,255,0.22)]"
          />
        </div>

        <div className="relative z-10 sx-surface rounded-2xl p-6 max-w-lg border border-white/10">
          <p className="text-on-surface text-base font-medium">
            Unified Venue Discovery, Provenance-Gated 3D Digital Twin, Matchday Companion, and Staff Command Governance.
          </p>
          <div className="flex items-center gap-3 mt-3">
            <span className="flex h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_12px_rgba(0,210,255,0.9)] animate-pulse" />
            <span className="text-cyan-300 text-xs font-mono font-bold tracking-widest uppercase">
              Firebase + Spring Boot Identity Sync
            </span>
          </div>
        </div>
      </div>

      {/* Left Side: Glassmorphic Login Form */}
      <div className="relative w-full lg:w-2/5 flex flex-col justify-center items-center p-8 sm:p-12 z-20 min-h-screen lg:h-screen lg:bg-surface-container-lowest/90 lg:backdrop-blur-xl bg-[#070b12] overflow-y-auto">
        <div className="mb-6 flex flex-col items-center text-center lg:hidden">
          <StadiumXLogo
            variant="full"
            size="lg"
            showWordmark={false}
            imageClassName="w-56 h-auto mb-2"
          />
          <p className="text-zinc-400 font-mono font-bold tracking-[0.2em] uppercase text-[10px]">
            Smart Stadium Ecosystem
          </p>
        </div>

        <div className="w-full max-w-md bg-surface-container-lowest/70 lg:bg-surface-container-lowest/50 backdrop-blur-[40px] rounded-2xl p-6 sm:p-8 border border-white/10 shadow-[0_25px_60px_rgba(0,0,0,0.8),inset_0_0_0_1px_rgba(255,255,255,0.05)] relative overflow-hidden">
          <div className="mb-6 relative z-10">
            <div className="flex items-center gap-3 mb-2">
              <StadiumXLogo variant="icon" size="sm" decorative />
              <h2 className="text-on-surface text-2xl sm:text-3xl font-extrabold tracking-tight drop-shadow-sm">
                {authMode === 'login' ? 'Access Portal' : authMode === 'register' ? 'Create Account' : 'Reset Password'}
              </h2>
            </div>
            <p className="text-on-surface-variant text-xs sm:text-sm font-medium">
              {authMode === 'login'
                ? 'Authenticate to access the stadium digital twin.'
                : authMode === 'register'
                ? 'Register your profile for cricket match tickets.'
                : 'Enter your email to receive recovery instructions.'}
            </p>
          </div>
          
          {error && (
            <div
              role="alert"
              className="mb-4 p-3.5 bg-red-500/10 border border-red-500/40 rounded-xl text-red-400 text-xs sm:text-sm font-medium relative z-10 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="mb-4 p-3.5 bg-emerald-500/10 border border-emerald-500/40 rounded-xl text-emerald-400 text-xs sm:text-sm font-medium relative z-10 flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Development Quick-Fill Credentials (Strictly hidden in production) */}
          {isDev && authMode === 'login' && (
            <div className="mb-6 relative z-10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Dev Demo Quick-Fill</span>
                <span className="text-[10px] text-primary/70 font-mono">Local Only</span>
              </div>
              <div className="flex p-1 bg-surface-container-lowest/90 rounded-xl border border-white/5 shadow-inner">
                <button 
                  type="button"
                  onClick={() => setDemoCredentials('admin')}
                  className={`flex-1 py-1.5 text-xs font-bold tracking-wide rounded-lg transition-all ${
                    activeTab === 'admin' ? 'bg-cyan-500 text-black shadow-md' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Admin
                </button>
                <button 
                  type="button"
                  onClick={() => setDemoCredentials('vip')}
                  className={`flex-1 py-1.5 text-xs font-bold tracking-wide rounded-lg transition-all ${
                    activeTab === 'vip' ? 'bg-yellow-500 text-black shadow-md' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  VIP Staff
                </button>
                <button 
                  type="button"
                  onClick={() => setDemoCredentials('user')}
                  className={`flex-1 py-1.5 text-xs font-bold tracking-wide rounded-lg transition-all ${
                    activeTab === 'user' ? 'bg-white text-black shadow-md' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Customer
                </button>
              </div>
            </div>
          )}

          <form className="space-y-4 relative z-10" onSubmit={handleManualSubmit}>
            {authMode === 'register' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="login-display-name"
                  className="block text-xs font-bold tracking-[0.12em] uppercase text-on-surface-variant"
                >
                  Display Name
                </label>
                <div className="relative group">
                  <input 
                    id="login-display-name"
                    type="text"
                    value={displayName}
                    onChange={e => setDisplayName(e.target.value)}
                    placeholder="Supporter Name"
                    className="w-full bg-surface-container-lowest/80 border border-white/10 text-on-surface rounded-xl py-2.5 px-4 text-sm font-medium transition-all focus:border-primary/60 focus:bg-surface-container-low focus:outline-none focus:ring-1 focus:ring-primary/60 shadow-inner" 
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block text-xs font-bold tracking-[0.12em] uppercase text-on-surface-variant"
              >
                Email Address
              </label>
              <div className="relative group">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-outline group-focus-within:text-primary transition-colors">
                  <BadgeInfo className="w-4 h-4" aria-hidden="true" />
                </span>
                <input 
                  id="login-email"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="name@stadiumx.com"
                  required
                  className="w-full bg-surface-container-lowest/80 border border-white/10 text-on-surface rounded-xl py-2.5 pl-10 pr-4 text-sm font-medium transition-all focus:border-primary/60 focus:bg-surface-container-low focus:outline-none focus:ring-1 focus:ring-primary/60 shadow-inner" 
                />
              </div>
            </div>

            {authMode !== 'forgot_password' && (
              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-bold tracking-[0.12em] uppercase text-on-surface-variant"
                  >
                    Password
                  </label>
                  {authMode === 'login' && (
                    <button
                      type="button"
                      onClick={() => { setAuthMode('forgot_password'); setError(''); setSuccessMessage(''); }}
                      className="text-[11px] text-primary/80 hover:text-primary font-medium transition-colors"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative group">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-outline group-focus-within:text-primary transition-colors">
                    <Key className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <input 
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    minLength={6}
                    className="w-full bg-surface-container-lowest/80 border border-white/10 text-on-surface rounded-xl py-2.5 pl-10 pr-10 text-sm font-medium transition-all focus:border-primary/60 focus:bg-surface-container-low focus:outline-none focus:ring-1 focus:ring-primary/60 shadow-inner" 
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword(p => !p)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-outline hover:text-on-surface transition-colors focus:outline-none focus-visible:text-cyan-300"
                  >
                    {showPassword ? <Eye className="w-4 h-4" aria-hidden="true" /> : <EyeOff className="w-4 h-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>
            )}

            <button 
              type="submit" 
              disabled={isLoading}
              className="w-full py-3.5 rounded-xl font-bold tracking-wider text-black bg-gradient-to-r from-primary via-primary-container to-primary shadow-[0_0_25px_rgba(165,231,255,0.3)] hover:shadow-[0_0_40px_rgba(165,231,255,0.6)] hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 mt-4 disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Processing...</span>
                </>
              ) : (
                <>
                  <span>
                    {authMode === 'login' ? 'Sign In' : authMode === 'register' ? 'Register Account' : 'Send Reset Link'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Mode Switcher */}
          <div className="mt-4 text-center relative z-10 text-xs">
            {authMode === 'login' && (
              <p className="text-zinc-400">
                Don't have an account?{' '}
                <button
                  type="button"
                  onClick={() => { setAuthMode('register'); setError(''); setSuccessMessage(''); }}
                  className="text-primary font-bold hover:underline"
                >
                  Create one now
                </button>
              </p>
            )}
            {authMode === 'register' && (
              <p className="text-zinc-400">
                Already registered?{' '}
                <button
                  type="button"
                  onClick={() => { setAuthMode('login'); setError(''); setSuccessMessage(''); }}
                  className="text-primary font-bold hover:underline"
                >
                  Sign in here
                </button>
              </p>
            )}
            {authMode === 'forgot_password' && (
              <p className="text-zinc-400">
                Remember your credentials?{' '}
                <button
                  type="button"
                  onClick={() => { setAuthMode('login'); setError(''); setSuccessMessage(''); }}
                  className="text-primary font-bold hover:underline"
                >
                  Return to login
                </button>
              </p>
            )}
          </div>

          <div className="relative flex items-center py-5 z-10">
            <div className="flex-grow border-t border-white/10"></div>
            <span className="flex-shrink-0 mx-3 text-primary text-[10px] uppercase tracking-widest font-bold">Or Continue With</span>
            <div className="flex-grow border-t border-white/10"></div>
          </div>

          <div className="relative z-10">
            <button 
              type="button"
              onClick={handleGoogleLogin}
              disabled={isLoading}
              className="w-full py-3 bg-surface-container-lowest/80 border border-primary/30 rounded-xl flex justify-center items-center hover:bg-primary/10 hover:border-primary hover:shadow-[0_0_20px_rgba(165,231,255,0.2)] transition-all text-on-surface group shadow-inner gap-3"
            >
               <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
                 <path d="M12.545,10.239v3.821h5.445c-0.712,2.315-2.647,3.972-5.445,3.972c-3.332,0-6.033-2.701-6.033-6.032s2.701-6.032,6.033-6.032c1.498,0,2.866,0.549,3.921,1.453l2.814-2.814C17.503,2.988,15.139,2,12.545,2C7.021,2,2.543,6.477,2.543,12s4.478,10,10.002,10c8.396,0,10.249-7.85,9.426-11.748L12.545,10.239z"/>
               </svg>
               <span className="font-bold tracking-wider text-xs uppercase group-hover:text-primary transition-colors">
                 {isLoading ? 'Connecting...' : 'Google Account'}
               </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
