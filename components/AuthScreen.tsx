'use client';

import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Lock, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { useFirebase } from './FirebaseProvider';
import { PWAInstallButton } from './PWAInstallPrompt';

export function AuthScreen() {
  const {
    firebaseUser,
    isEmailVerified,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resendVerificationEmail,
    refreshUserVerification,
    logout,
  } = useFirebase();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
        setNotice('Account created. A verification link was sent to your email address.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      if (msg.includes('operation-not-allowed')) {
        setError(
          'Email/Password sign-in is not yet enabled in the Firebase Console Authentication > Sign-in method tab. Use Google Sign-In or enable Email/Password in Firebase Console.'
        );
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  // Signed in via Email/Password but awaiting email verification
  if (firebaseUser && !isEmailVerified) {
    return (
      <div className="min-h-screen bg-[#0B0E14] text-[#E6EAF2] flex flex-col justify-between p-6">
        <header className="max-w-6xl w-full mx-auto flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            TradeMaster AI
          </span>
          <div className="flex items-center gap-3">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-lg border border-[#232A3B] px-3 py-1.5 text-xs font-medium text-[#94A3B8] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          </div>
        </header>

        <main className="max-w-md w-full mx-auto my-12 rounded-xl border border-[#232A3B] bg-[#131722] p-6 space-y-5">
          <div className="flex items-center gap-3">
            <Mail className="w-5 h-5 text-[#2962FF] shrink-0" />
            <h1 className="text-xl font-semibold text-white">Verify your email address</h1>
          </div>
          <p className="text-sm text-[#94A3B8] leading-relaxed">
            A verification email was sent to <span className="text-white font-medium">{firebaseUser.email}</span>.
            Confirm your email before connecting MetaTrader 5 accounts or starting automated copy trading.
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
                  setNotice('Email is not marked verified yet. Check your inbox and click the link.');
                }
                setBusy(false);
              }}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#2962FF] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1E53E5] transition-colors disabled:opacity-50"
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
                  setError(err instanceof Error ? err.message : 'Unable to resend verification.');
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full rounded-lg border border-[#232A3B] bg-[#161B26] px-4 py-2.5 text-sm font-medium text-[#E6EAF2] hover:bg-[#1E2534] transition-colors disabled:opacity-50"
            >
              Resend Verification Email
            </button>
          </div>
        </main>

        <footer className="max-w-6xl w-full mx-auto text-xs text-[#64748B] flex items-center justify-between">
          <span>TradeMaster AI · EUR/USD Autonomous Engine</span>
          <span>Encrypted MT5 Sessions</span>
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0E14] text-[#E6EAF2] flex flex-col justify-between">
      <header className="border-b border-[#1E222D]">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            TradeMaster AI
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm text-[#94A3B8]">
            <a href="#architecture" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Seven Agents
            </a>
            <a href="#risk" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Risk Protection
            </a>
            <a href="#onboarding" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              MT5 Copy Trading
            </a>
          </nav>
          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => void handleGoogle()}
              disabled={busy}
              className="rounded-lg bg-[#2962FF] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E53E5] transition-colors whitespace-nowrap shrink-0"
            >
              Continue with Google
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-6 py-10 lg:py-14 grid lg:grid-cols-12 gap-10 items-stretch">
        <section className="lg:col-span-7 flex flex-col justify-center space-y-6">
          <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
            <span>EUR/USD Exclusive</span>
            <span aria-hidden="true">·</span>
            <span>7-Agent Consensus</span>
            <span aria-hidden="true">·</span>
            <span>MT5 Direct Bridge</span>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white text-balance leading-[1.12]">
            Institutional EUR/USD copy trading driven by seven coordinated AI agents.
          </h1>

          <p className="text-base text-[#94A3B8] max-w-2xl leading-relaxed">
            Connect your Demo or Live MetaTrader 5 account, set your individual per-trade USD allocation,
            and mirror AI-validated scalping and intraday positions protected by mandatory stop-loss
            and dynamic trailing profit locks.
          </p>

          <div id="architecture" className="grid sm:grid-cols-3 gap-4 pt-2">
            <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-4 space-y-1.5">
              <div className="text-xs font-medium text-[#089981]">Free Demo Onboarding</div>
              <div className="text-sm font-semibold text-white">Zero Capital Risk</div>
              <p className="text-xs text-[#94A3B8]">
                Test live AI entries and trailing stops on Demo MT5 servers at no membership cost.
              </p>
            </div>
            <div id="risk" className="rounded-xl border border-[#1E222D] bg-[#131722] p-4 space-y-1.5">
              <div className="text-xs font-medium text-[#2962FF]">Centralized Risk Policy</div>
              <div className="text-sm font-semibold text-white">Mandatory Stop-Loss</div>
              <p className="text-xs text-[#94A3B8]">
                No Martingale, no revenge trading, and active position protection even during AI outages.
              </p>
            </div>
            <div id="onboarding" className="rounded-xl border border-[#1E222D] bg-[#131722] p-4 space-y-1.5">
              <div className="text-xs font-medium text-[#F59E0B]">Isolated Execution</div>
              <div className="text-sm font-semibold text-white">Your Capital Stays Yours</div>
              <p className="text-xs text-[#94A3B8]">
                Trading funds remain in your broker MT5 account, separate from USDT live memberships.
              </p>
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 flex items-center">
          <div className="w-full rounded-xl border border-[#232A3B] bg-[#131722] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">
                {mode === 'login' ? 'Member & Admin Sign In' : 'Create Trader Account'}
              </h2>
              <div className="flex items-center gap-1 p-1 bg-[#0B0E14] rounded-lg border border-[#1E222D]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                    mode === 'login' ? 'bg-[#1E2534] text-white' : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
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
              <span className="px-3 text-xs text-[#64748B]">or with email</span>
              <div className="flex-grow border-t border-[#1E222D]" />
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-3.5">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                    Full Name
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
                  Email Address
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
                {mode === 'login' ? 'Sign In to Terminal' : 'Create Account'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#1E222D]">
        <div className="max-w-7xl mx-auto px-6 py-4 text-xs text-[#64748B] flex flex-wrap items-center justify-between gap-4">
          <span>TradeMaster AI · Automated EUR/USD Multi-Agent Execution</span>
          <span>Firebase Authentication · AES-256-GCM MT5 Vault</span>
        </div>
      </footer>
    </div>
  );
}
