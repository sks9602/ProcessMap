
import React, { useState, useEffect } from 'react';
import { Check, Eye, EyeOff, Lock, Mail, User, X } from 'lucide-react';
import { getPasswordRequirements, validateEmail, validatePassword } from '../authValidation';
import { OAuthProvider } from '../types';

interface AuthModalProps {
  initialMode: 'LOGIN' | 'SIGNUP';
  isOpen: boolean;
  onClose: () => void;
  onLogin: (email: string, password: string) => Promise<void>;
  onSignup: (email: string, password: string, name: string) => Promise<void>;
  onOAuthLogin: (provider: OAuthProvider) => Promise<void>;
  canClose?: boolean;
}

const OAUTH_PROVIDERS: Array<{
  id: OAuthProvider;
  label: string;
  mark: string;
  className: string;
}> = [
  { id: 'google', label: 'Google', mark: 'G', className: 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50' },
  { id: 'naver', label: 'Naver', mark: 'N', className: 'border-[#03C75A] bg-[#03C75A] text-white hover:bg-[#02b351]' },
  { id: 'kakao', label: 'Kakao', mark: 'K', className: 'border-[#FEE500] bg-[#FEE500] text-[#191919] hover:bg-[#f4dc00]' },
];

/** Renders the full-screen authentication gateway for the Process Map workspace. */
export const AuthModal: React.FC<AuthModalProps> = ({ initialMode, isOpen, onClose, onLogin, onSignup, onOAuthLogin, canClose = false }) => {
  const [mode, setMode] = useState<'LOGIN' | 'SIGNUP'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingProvider, setLoadingProvider] = useState<OAuthProvider | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setName('');
    setShowPassword(false);
    setLoadingProvider(null);
  }, [initialMode, isOpen]);

  if (!isOpen) return null;

  /** Validates the active form before delegating to the mock authentication API. */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const emailError = validateEmail(email);
    const passwordError = validatePassword(password);
    const validationError = emailError
      ?? passwordError
      ?? (mode === 'SIGNUP' && !name.trim() ? '이름을 입력해 주세요.' : null)
      ?? (mode === 'SIGNUP' && password !== confirmPassword ? '패스워드와 패스워드 확인 값이 일치하지 않습니다.' : null);

    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);

    try {
      if (mode === 'LOGIN') {
        await onLogin(email.trim().toLowerCase(), password);
      } else {
        await onSignup(email.trim().toLowerCase(), password, name.trim());
      }
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '인증에 실패했습니다. 다시 시도해 주세요.');
    } finally {
      setLoading(false);
    }
  };

  /** Switches authentication modes and clears mode-specific feedback. */
  const switchMode = (nextMode: 'LOGIN' | 'SIGNUP') => {
    setMode(nextMode);
    setError(null);
    setPassword('');
    setConfirmPassword('');
  };

  /** Completes a provider-specific mock OAuth flow and closes the gateway on success. */
  const handleOAuthLogin = async (provider: OAuthProvider) => {
    setError(null);
    setLoading(true);
    setLoadingProvider(provider);

    try {
      await onOAuthLogin(provider);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'OAuth 로그인에 실패했습니다. 다시 시도해 주세요.');
    } finally {
      setLoading(false);
      setLoadingProvider(null);
    }
  };

  const passwordRequirements = getPasswordRequirements(password);

  return (
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center overflow-y-auto bg-slate-950 bg-cover bg-center px-4 py-8"
      style={{ backgroundImage: "url('/process-map-auth-background.png')" }}
    >
      <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-[3px]" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
        className="relative z-10 w-full max-w-[440px] overflow-hidden rounded-2xl border border-white/15 bg-white/95 shadow-[0_32px_90px_rgba(2,8,23,0.6)] backdrop-blur-xl"
      >
        {canClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication"
            className="absolute right-4 top-4 z-20 rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={20} />
          </button>
        )}

        <div className="border-b border-slate-200 bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-900 px-8 pb-7 pt-8 text-white">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-300/25 bg-cyan-400/10 shadow-inner">
              <span className="h-2.5 w-2.5 rounded-full bg-cyan-300 shadow-[14px_0_0_#60a5fa,-14px_0_0_#fbbf24]" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-cyan-200">Workflow intelligence</p>
              <h1 className="text-lg font-extrabold tracking-tight">PROCESS MAP</h1>
            </div>
          </div>
          <h2 id="auth-title" className="text-2xl font-bold">
            {mode === 'LOGIN' ? 'Welcome back' : 'Create your account'}
          </h2>
          <p className="mt-1.5 text-sm text-blue-100/80">
            {mode === 'LOGIN' ? 'Sign in to open your Process Map workspace.' : 'Use your email address as your account ID.'}
          </p>
        </div>

        <div className="px-8 py-7">
          <div className="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1" aria-label="Authentication mode">
            <button type="button" onClick={() => switchMode('LOGIN')} className={`rounded-lg px-3 py-2 text-sm font-bold transition-all ${mode === 'LOGIN' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>Log In</button>
            <button type="button" onClick={() => switchMode('SIGNUP')} className={`rounded-lg px-3 py-2 text-sm font-bold transition-all ${mode === 'SIGNUP' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>Sign Up</button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {error && (
              <div role="alert" className="flex items-start rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                <span className="mr-2" aria-hidden="true">⚠</span> {error}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label htmlFor="auth-email" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">ID · Email</label>
                <div className="relative">
                  <Mail size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    autoFocus
                    className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm outline-none transition-all focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    placeholder="name@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </div>

              {mode === 'SIGNUP' && (
                <div>
                  <label htmlFor="auth-name" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">Name</label>
                  <div className="relative">
                    <User size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input id="auth-name" type="text" required autoComplete="name" className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm outline-none transition-all focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20" placeholder="이름" value={name} onChange={(e) => setName(e.target.value)} />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="auth-password" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">Password</label>
                <div className="relative">
                  <Lock size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={mode === 'LOGIN' ? 'current-password' : 'new-password'}
                    className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-11 text-sm outline-none transition-all focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700">
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
                {mode === 'SIGNUP' && (
                  <ul className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1" aria-label="Password requirements">
                    {passwordRequirements.map(requirement => (
                      <li key={requirement.label} className={`flex items-center gap-1 text-[11px] ${requirement.met ? 'text-emerald-600' : 'text-slate-400'}`}>
                        <Check size={12} strokeWidth={3} /> {requirement.label}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {mode === 'SIGNUP' && (
                <div>
                  <label htmlFor="auth-confirm-password" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">Confirm Password</label>
                  <div className="relative">
                    <Lock size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      id="auth-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm outline-none transition-all focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                      placeholder="••••••••"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className={`flex w-full justify-center rounded-lg border border-transparent px-4 py-3 text-sm font-bold uppercase tracking-wider text-white shadow-md transition-all ${loading ? 'cursor-not-allowed bg-blue-400' : 'bg-blue-600 hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-lg'}`}
            >
              {loading ? 'Processing...' : (mode === 'LOGIN' ? 'Sign In' : 'Create Account')}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3" aria-hidden="true">
            <span className="h-px flex-1 bg-slate-200" />
            <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-400">or continue with</span>
            <span className="h-px flex-1 bg-slate-200" />
          </div>

          <div className="grid grid-cols-3 gap-2" aria-label="OAuth login providers">
            {OAUTH_PROVIDERS.map(provider => (
              <button
                key={provider.id}
                type="button"
                disabled={loading}
                onClick={() => handleOAuthLogin(provider.id)}
                aria-label={`Continue with ${provider.label}`}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-lg border px-2 py-2 text-xs font-bold shadow-sm transition-all hover:-translate-y-0.5 hover:shadow disabled:cursor-not-allowed disabled:opacity-60 ${provider.className}`}
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-black/5 text-xs font-black" aria-hidden="true">{provider.mark}</span>
                <span>{loadingProvider === provider.id ? 'Connecting…' : provider.label}</span>
              </button>
            ))}
          </div>

          <div className="mt-6 border-t border-slate-100 pt-5 text-center">
            <p className="text-sm text-slate-600">
              {mode === 'LOGIN' ? "Don't have an account? " : "Already have an account? "}
              <button
                type="button"
                onClick={() => switchMode(mode === 'LOGIN' ? 'SIGNUP' : 'LOGIN')}
                className="ml-1 font-bold text-blue-600 hover:text-blue-800 hover:underline focus:outline-none"
              >
                {mode === 'LOGIN' ? 'Sign up now' : 'Log in here'}
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
