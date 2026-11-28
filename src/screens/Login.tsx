import { ArrowRight, EyeOff, Eye, BadgeInfo, Key, UserPlus, LogIn, RefreshCw, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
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
      <div className="absolute lg:relative inset-0 lg:inset-auto lg:w-3/5 lg:h-screen lg:flex lg:items-center lg:justify-center z-0 lg:z-10 overflow-hidden">
        <div 
          className="absolute inset-0 bg-cover bg-center animate-slow-zoom" 
          style={{ backgroundImage: "url('https://lh3.googleusercontent.com/aida-public/AB6AXuAm8fhO9xvmXkLm1UZeNuwGBtpuUMR94y2PMiPerEYsbCVscs0rWH8Q5Hp8BPAVrfclnnDCvGQnpkZCL6Z0JKeqXsmgNMsTjbOfkYuET4MuSev_zp6A2nnnYXPck_BzeBD9KVOtuhP7wYnCFNHrvgXhkfc6EQE9PHEAyfSafUofSPk48X-fJKZF1RwYVHth-gOKAB7ycOH0cXC-Rv_zlWfzaM9Ok_j8HhSx8umpK10W-4cHiaS7IN2vv-aIqQEJEHrd0NEM8IlaiCA')", opacity: 0.5 }}
        ></div>
        <div className="absolute inset-0 bg-gradient-to-r from-surface via-surface/80 to-transparent lg:hidden"></div>
        <div className="absolute inset-0 bg-gradient-to-l from-surface/40 via-surface/10 to-surface lg:block hidden"></div>
        
        {/* Decorative elements */}
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/20 rounded-full blur-[100px] pointer-events-none animate-float"></div>
        <div className="absolute bottom-1/4 right-1/4 w-[500px] h-[500px] bg-primary-container/15 rounded-full blur-[120px] pointer-events-none animate-float-delayed"></div>

        {/* Branding Overlay */}
        <div className="relative z-10 hidden lg:flex flex-col items-start p-16 w-full h-full justify-between pointer-events-none">
          <div>
             <h1 className="text-primary font-black text-7xl tracking-tighter drop-shadow-[0_0_30px_rgba(165,231,255,0.6)] animate-pulse-glow">STADIUMX</h1>
             <p className="text-on-surface font-semibold tracking-[0.3em] uppercase mt-4 text-sm drop-shadow-md">The Digital Colosseum</p>
          </div>
          <div className="bg-surface-container-low/40 backdrop-blur-[30px] border border-white/10 p-6 rounded-2xl max-w-md pointer-events-auto shadow-[0_15px_50px_rgba(0,0,0,0.5),inset_0_0_0_1px_rgba(255,255,255,0.05)]">
             <p className="text-on-surface text-lg font-medium italic drop-shadow-sm">"Initializing Zenith Engine..."</p>
             <div className="flex items-center gap-3 mt-4">
                <span className="flex h-2 w-2 rounded-full bg-secondary shadow-[0_0_12px_rgba(255,249,239,1)] animate-pulse"></span>
                <span className="text-on-surface text-sm font-bold tracking-widest uppercase">System Online</span>
             </div>
          </div>
        </div>
      </div>

      {/* Left Side: Glassmorphic Login Form */}
      <div className="relative w-full lg:w-2/5 flex flex-col justify-center items-center p-8 sm:p-12 z-20 min-h-screen lg:h-screen lg:bg-surface-container-lowest/80 lg:backdrop-blur-xl bg-transparent overflow-y-auto">
        <div className="mb-6 text-center lg:hidden">
          <h1 className="text-primary font-black text-5xl tracking-tighter drop-shadow-[0_0_20px_rgba(165,231,255,0.7)]">STADIUMX</h1>
          <p className="text-on-surface font-semibold tracking-[0.2em] uppercase mt-2 text-xs drop-shadow-md">The Digital Colosseum</p>
        </div>

        <div className="w-full max-w-md bg-surface-container-lowest/70 lg:bg-surface-container-lowest/50 backdrop-blur-[40px] rounded-2xl p-6 sm:p-8 border border-white/10 shadow-[0_25px_60px_rgba(0,0,0,0.8),inset_0_0_0_1px_rgba(255,255,255,0.05)] relative overflow-hidden">
          <div className="mb-6 relative z-10">
            <h2 className="text-on-surface text-2xl sm:text-3xl font-extrabold tracking-tight mb-1 drop-shadow-sm">
              {authMode === 'login' ? 'Access Portal' : authMode === 'register' ? 'Create Account' : 'Reset Password'}
            </h2>
            <p className="text-on-surface-variant text-xs sm:text-sm font-medium">
              {authMode === 'login'
                ? 'Authenticate to access the stadium digital twin.'
                : authMode === 'register'
                ? 'Register your profile for cricket match tickets.'
                : 'Enter your email to receive recovery instructions.'}
            </p>
          </div>
          
          {error && (
            <div className="mb-4 p-3.5 bg-red-500/10 border border-red-500/40 rounded-xl text-red-400 text-xs sm:text-sm font-medium relative z-10 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div className="mb-4 p-3.5 bg-emerald-500/10 border border-emerald-500/40 rounded-xl text-emerald-400 text-xs sm:text-sm font-medium relative z-10 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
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
                <label className="block text-xs font-bold tracking-[0.12em] uppercase text-on-surface-variant">Display Name</label>
                <div className="relative group">
                  <input 
                    type="text"
                    value={displayName}
                    onChange={e => setDisplayName(e.target.value)}
                    placeholder="Virat Kohli"
                    className="w-full bg-surface-container-lowest/80 border border-white/10 text-on-surface rounded-xl py-2.5 px-4 text-sm font-medium transition-all focus:border-primary/60 focus:bg-surface-container-low focus:outline-none focus:ring-1 focus:ring-primary/60 shadow-inner" 
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-bold tracking-[0.12em] uppercase text-on-surface-variant">Email Address</label>
              <div className="relative group">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-outline group-focus-within:text-primary transition-colors">
                  <BadgeInfo className="w-4 h-4" />
                </span>
                <input 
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
                  <label className="block text-xs font-bold tracking-[0.12em] uppercase text-on-surface-variant">Password</label>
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
                    <Key className="w-4 h-4" />
                  </span>
                  <input 
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    minLength={6}
                    className="w-full bg-surface-container-lowest/80 border border-white/10 text-on-surface rounded-xl py-2.5 pl-10 pr-10 text-sm font-medium transition-all focus:border-primary/60 focus:bg-surface-container-low focus:outline-none focus:ring-1 focus:ring-primary/60 shadow-inner" 
                  />
                  <button type="button" onClick={() => setShowPassword(p => !p)} className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-outline hover:text-on-surface transition-colors">
                    {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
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
