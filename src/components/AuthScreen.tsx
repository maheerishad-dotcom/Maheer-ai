import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Loader2 } from 'lucide-react';
import type { LanguageCode, UserProfile } from '../types';
import { loginUser, signupUser, googleAuthUser } from '../utils/api';
import { LANGUAGES } from '../utils/i18n';
import { validateEmail, validateName, validatePassword } from '../utils/validation';
import { AMBIENT_ORB_SRC, MaheerLogo } from './MaheerLogo';

interface AuthScreenProps {
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  onAuthenticated: (user: UserProfile) => void;
  onContinueGuest: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  language,
  onChangeLanguage,
  onAuthenticated,
  onContinueGuest,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'signup') {
      const nameErr = validateName(name);
      if (nameErr) {
        setError(nameErr);
        return;
      }
    }
    const emailErr = validateEmail(email);
    if (emailErr) {
      setError(emailErr);
      return;
    }
    const passErr = validatePassword(password, mode === 'signup');
    if (passErr) {
      setError(passErr);
      return;
    }

    setSubmitting(true);
    try {
      const user =
        mode === 'signup'
          ? await signupUser({ name: name.trim(), email: email.trim(), password, preferredLanguage: language })
          : await loginUser({ email: email.trim(), password });
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleAuth = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const user = await googleAuthUser({ preferredLanguage: language });
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen w-full overflow-hidden bg-[#08070d] text-[#f3f0fa]">
      {/* Ambient background glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-[540px] w-[720px] -translate-x-1/2 rounded-full bg-violet-700/18 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-48 -right-24 h-[420px] w-[420px] rounded-full bg-purple-900/20 blur-[110px]"
      />

      <div className="relative z-10 mx-auto grid w-full max-w-6xl grid-cols-1 items-stretch lg:grid-cols-12">
        {/* Desktop brand showcase */}
        <section className="hidden flex-col justify-between p-12 lg:col-span-6 lg:flex">
          <div className="flex items-center gap-3">
            <MaheerLogo size="sm" glow breathe />
            <span className="font-display text-lg font-semibold tracking-wide text-white">
              MAHEER AI
            </span>
          </div>

          <div className="my-auto max-w-md space-y-6">
            <div className="relative mx-auto w-72 overflow-hidden rounded-3xl border border-[#241d3a] bg-black">
              <img
                src={AMBIENT_ORB_SRC}
                alt="Luminous obsidian purple orb"
                referrerPolicy="no-referrer"
                className="aspect-square w-full object-cover"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-3xl ring-1 ring-inset ring-violet-400/15"
              />
            </div>
            <div className="space-y-3">
              <h1
                className="font-display text-4xl font-semibold leading-tight tracking-tight text-white"
                style={{ textWrap: 'balance' }}
              >
                Your personal assistant across English, Urdu, and Hindi.
              </h1>
              <p className="text-[15px] leading-relaxed text-[#b2a8cc]">
                Stream answers, talk by voice, hear replies read aloud, write stories and essays, build clean code, and compose vector artwork.
              </p>
            </div>
          </div>

          <p className="text-xs text-[#7c7298]">
            English · اردو · हिन्दी · Voice &amp; Speech · Installable on Android
          </p>
        </section>

        {/* Auth form panel */}
        <section className="flex flex-col justify-center px-5 py-10 sm:px-10 lg:col-span-6 lg:px-14">
          <div className="mx-auto w-full max-w-md">
            {/* Mobile brand header */}
            <div className="mb-8 flex flex-col items-center text-center lg:hidden">
              <MaheerLogo size="lg" glow breathe className="mb-4" />
              <h1 className="font-display text-2xl font-semibold tracking-wide text-white">
                MAHEER AI
              </h1>
              <p className="mt-1.5 text-sm text-[#a69cbf]">
                Smart assistant in English, Urdu &amp; Hindi
              </p>
            </div>

            {/* Language selector */}
            <div className="mb-6 flex justify-center lg:justify-end">
              <div
                role="group"
                aria-label="Choose language"
                className="inline-flex items-center gap-1 rounded-xl border border-[#241d3a] bg-[#0f0c19] p-1"
              >
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => onChangeLanguage(lang.code)}
                    className={`min-h-[34px] whitespace-nowrap rounded-lg px-3 py-1 text-xs font-medium transition ${
                      language === lang.code
                        ? 'bg-violet-600 text-white'
                        : 'text-[#a69cbf] hover:text-white'
                    }`}
                  >
                    {lang.nativeLabel}
                  </button>
                ))}
              </div>
            </div>

            {/* Auth card */}
            <div className="rounded-3xl border border-[#272040] bg-[#0f0c19]/90 p-6 backdrop-blur-md sm:p-8">
              {/* Google Sign In button */}
              <button
                type="button"
                onClick={handleGoogleAuth}
                disabled={submitting}
                className="mb-5 flex min-h-[48px] w-full items-center justify-center gap-3 rounded-xl border border-[#31284d] bg-[#141022] px-4 text-sm font-semibold text-white transition hover:border-violet-500/50 hover:bg-[#1a142d] active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
              >
                <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#EA4335"
                    d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.8 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.9C6.2 7.1 8.9 5 12 5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.8z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.3 14.7c-.2-.7-.4-1.5-.4-2.4s.2-1.7.4-2.4L1.6 7C.6 9 0 11.4 0 14s.6 5 1.6 7l3.7-2.9z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5.3L1.6 15.9C3.5 19.7 7.4 23 12 23z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              <div className="mb-5 flex items-center gap-3 text-xs text-[#6d6489]">
                <span className="h-px flex-1 bg-[#221c38]" />
                <span>or with email</span>
                <span className="h-px flex-1 bg-[#221c38]" />
              </div>

              <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-[#090710] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`min-h-[40px] rounded-lg text-sm font-medium transition whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-violet-600 text-white'
                      : 'text-[#9d93b8] hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError(null);
                  }}
                  className={`min-h-[40px] rounded-lg text-sm font-medium transition whitespace-nowrap ${
                    mode === 'signup'
                      ? 'bg-violet-600 text-white'
                      : 'text-[#9d93b8] hover:text-white'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                {mode === 'signup' && (
                  <div>
                    <label htmlFor="auth-name" className="mb-1.5 block text-xs font-medium text-[#c5bce0]">
                      Full Name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Maheer Irshad"
                      className="min-h-[46px] w-full rounded-xl border border-[#2b2345] bg-[#090710] px-4 text-sm text-white placeholder-[#685e85] transition focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="mb-1.5 block text-xs font-medium text-[#c5bce0]">
                    Email Address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="min-h-[46px] w-full rounded-xl border border-[#2b2345] bg-[#090710] px-4 text-sm text-white placeholder-[#685e85] transition focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                  />
                </div>

                <div>
                  <label htmlFor="auth-password" className="mb-1.5 block text-xs font-medium text-[#c5bce0]">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'signup' ? 'At least 8 characters' : 'Enter your password'}
                      className="min-h-[46px] w-full rounded-xl border border-[#2b2345] bg-[#090710] px-4 pr-12 text-sm text-white placeholder-[#685e85] transition focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[#8c82a8] transition hover:text-white"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-500/35 bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-200"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-5 text-sm font-semibold text-white transition hover:from-violet-500 hover:to-purple-500 active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <span>{mode === 'signup' ? 'Create Account' : 'Sign In'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="my-5 flex items-center gap-3 text-xs text-[#6d6489]">
                <span className="h-px flex-1 bg-[#221c38]" />
                <span>or</span>
                <span className="h-px flex-1 bg-[#221c38]" />
              </div>

              <button
                type="button"
                onClick={onContinueGuest}
                className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#2c2447] bg-[#141022] px-4 text-sm font-medium text-[#ddd5f5] transition hover:border-violet-500/50 hover:bg-[#1a142d] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
              >
                Continue as Guest
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
