'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Lock,
  LogIn,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useFirebase } from './FirebaseProvider';
import { SubtleWaveBackdrop } from './SubtleWaveBackdrop';

export function AuthScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reducedMotion = useReducedMotion();

  const {
    authReady,
    firebaseUser,
    isEmailVerified,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resendVerificationEmail,
    refreshUserVerification,
    logout,
  } = useFirebase();

  const requestedMode = searchParams.get('mode') === 'register' ? 'register' : 'login';
  const [modeOverride, setModeOverride] = useState<'login' | 'register' | null>(null);
  const mode = modeOverride ?? requestedMode;

  const switchMode = (nextMode: 'login' | 'register') => {
    setModeOverride(nextMode);
    setError(null);
    router.replace(`/auth?mode=${nextMode}`, { scroll: false });
  };

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Redirect verified users straight to the terminal
  useEffect(() => {
    if (authReady && firebaseUser && isEmailVerified) {
      router.replace('/');
    }
  }, [authReady, firebaseUser, isEmailVerified, router]);

  const handleGoogle = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else {
        await registerWithEmail(email, password, displayName);
        setNotice('Account created. Verification link sent.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      if (msg.includes('operation-not-allowed')) {
        setError(
          'Enable Email/Password in Firebase Console > Authentication, or use Google Sign-In.'
        );
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  if (firebaseUser && !isEmailVerified) {
    return (
      <div className="relative min-h-screen bg-[#0B0E14] text-[#E6EAF2] flex flex-col justify-between overflow-hidden">
        <SubtleWaveBackdrop />

        <header className="relative z-10 border-b border-[#1E222D]/90 bg-[#0B0E14]/85 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <Link
              href="/"
              className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
            >
              TradeMaster AI
            </Link>
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-lg border border-[#232A3B] bg-[#131722] px-4 py-2 text-xs font-medium text-[#94A3B8] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          </div>
        </header>

        <main className="relative z-10 max-w-md w-full mx-auto px-4 py-12">
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-xl border border-[#232A3B] bg-[#131722]/95 backdrop-blur-md p-6 space-y-5"
          >
            <div className="flex items-center gap-3">
              <Mail className="w-5 h-5 text-[#2962FF] shrink-0" />
              <h1 className="text-xl font-semibold text-white">Verify your email</h1>
            </div>
            <p className="text-sm text-[#94A3B8]">
              Confirm the link sent to <span className="text-white font-medium">{firebaseUser.email}</span>.
            </p>
            {notice && (
              <div className="rounded-lg border border-[#089981]/30 bg-[#089981]/10 px-3 py-2 text-xs text-[#34D399]">
                {notice}
              </div>
            )}
            {error && (
              <div className="rounded-lg border border-[#F23645]/30 bg-[#F23645]/10 px-3 py-2 text-xs text-[#FCA5A5]">
                {error}
              </div>
            )}
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError(null);
                  const ok = await refreshUserVerification();
                  if (!ok) {
                    setNotice('Verification pending. Check your inbox.');
                  }
                  setBusy(false);
                }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#2962FF] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1E53E5] transition-colors disabled:opacity-50"
              >
                <RefreshCw className="w-4 h-4" />
                I Verified My Email
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await resendVerificationEmail();
                    setNotice('Verification link re-sent.');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Unable to resend.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full min-h-[44px] rounded-lg border border-[#232A3B] bg-[#161B26] px-4 py-2.5 text-sm font-medium text-[#E6EAF2] hover:bg-[#1E2534] transition-colors disabled:opacity-50"
              >
                Resend Link
              </button>
            </div>
          </motion.div>
        </main>

        <footer className="relative z-10 border-t border-[#1E222D]/90">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 text-xs text-[#64748B] flex items-center justify-between">
            <span>TradeMaster AI</span>
            <span>EUR/USD Autonomous Terminal</span>
          </div>
        </footer>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#0B0E14] text-[#E6EAF2] flex flex-col justify-between overflow-hidden">
      <SubtleWaveBackdrop />

      {/* Header with Back link & Register/Login switcher (Icon-only on mobile) */}
      <header className="relative z-10 border-b border-[#1E222D]/90 bg-[#0B0E14]/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              aria-label="Back to home"
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#232A3B] bg-[#131722] text-[#94A3B8] hover:text-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <Link
              href="/"
              className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
            >
              TradeMaster AI
            </Link>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => switchMode('login')}
              aria-label="Login"
              title="Login"
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg w-11 h-11 sm:w-auto sm:h-auto sm:px-4 sm:py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                mode === 'login'
                  ? 'bg-[#2962FF] text-white'
                  : 'border border-[#232A3B] bg-[#131722] text-[#E6EAF2] hover:bg-[#1E2534]'
              }`}
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Login</span>
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              aria-label="Register"
              title="Register"
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg w-11 h-11 sm:w-auto sm:h-auto sm:px-4 sm:py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                mode === 'register'
                  ? 'bg-[#2962FF] text-white'
                  : 'border border-[#232A3B] bg-[#131722] text-[#E6EAF2] hover:bg-[#1E2534]'
              }`}
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Register</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-md w-full mx-auto px-4 py-10 sm:py-14">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="w-full rounded-xl border border-[#232A3B] bg-[#131722]/95 backdrop-blur-md p-6 sm:p-7 space-y-5"
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-xl font-bold text-white">
                {mode === 'login' ? 'Sign In' : 'Create Account'}
              </h1>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                {mode === 'login' ? 'Access your EUR/USD terminal' : 'Start with Free Demo access'}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#0B0E14] rounded-lg border border-[#1E222D]">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  mode === 'login' ? 'bg-[#1E2534] text-white' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  mode === 'register' ? 'bg-[#1E2534] text-white' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                Register
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleGoogle()}
            disabled={busy}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2.5 rounded-lg bg-white text-[#0B0E14] px-4 py-2.5 text-sm font-semibold hover:bg-[#E2E8F0] transition-colors disabled:opacity-50"
          >
            <ShieldCheck className="w-4 h-4 text-[#2962FF]" />
            Continue with Google
          </button>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-[#1E222D]" />
            <span className="px-3 text-xs text-[#64748B]">or email</span>
            <div className="flex-grow border-t border-[#1E222D]" />
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Name
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex Mercer"
                  className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] px-3.5 py-2.5 text-sm text-white placeholder:text-[#475569] focus:border-[#2962FF] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="trader@domain.com"
                className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] px-3.5 py-2.5 text-sm text-white placeholder:text-[#475569] focus:border-[#2962FF] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] px-3.5 py-2.5 text-sm text-white placeholder:text-[#475569] focus:border-[#2962FF] focus:outline-none"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-[#F23645]/40 bg-[#F23645]/10 px-3 py-2 text-xs text-[#FCA5A5]">
                {error}
              </div>
            )}

            {notice && (
              <div className="rounded-lg border border-[#089981]/40 bg-[#089981]/10 px-3 py-2 text-xs text-[#34D399] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{notice}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#2962FF] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E53E5] transition-colors disabled:opacity-50"
            >
              <Lock className="w-4 h-4" />
              {mode === 'login' ? 'Enter Terminal' : 'Create Account'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </motion.div>
      </main>

      <footer className="relative z-10 border-t border-[#1E222D]/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 text-xs text-[#64748B] flex flex-wrap items-center justify-between gap-4">
          <span>TradeMaster AI · EUR/USD Autonomous Execution</span>
          <span>Encrypted MT5 Sessions</span>
        </div>
      </footer>
    </div>
  );
}
