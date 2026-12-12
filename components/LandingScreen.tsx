'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, LogIn, UserPlus } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import heroTradingDeskImg from '@/src/assets/images/hero_trading_desk_1797053492932.jpg';
import cardAiConsensusImg from '@/src/assets/images/card_ai_consensus_1797053492230.jpg';
import cardMt5VaultImg from '@/src/assets/images/card_mt5_vault_1797053493351.jpg';
import { SubtleWaveBackdrop } from './SubtleWaveBackdrop';

export function LandingScreen() {
  const reducedMotion = useReducedMotion();

  return (
    <div className="relative min-h-screen bg-[#0B0E14] text-[#E6EAF2] flex flex-col justify-between overflow-hidden">
      <SubtleWaveBackdrop />

      {/* 3-Zone Top Bar: Brand — Nav Links — Login & Register (Icon-only on mobile) */}
      <header className="relative z-10 border-b border-[#1E222D]/90 bg-[#0B0E14]/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <Link
            href="/"
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            TradeMaster AI
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm text-[#94A3B8]">
            <a
              href="#terminal-preview"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Terminal
            </a>
            <a
              href="#agents-preview"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              AI Agents
            </a>
            <a
              href="#vault-preview"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              MT5 Vault
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <Link
              href="/auth?mode=login"
              aria-label="Login"
              title="Login"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#232A3B] bg-[#131722] w-11 h-11 sm:w-auto sm:h-auto sm:px-4 sm:py-2 text-xs font-medium text-[#E6EAF2] hover:bg-[#1E2534] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Login</span>
            </Link>
            <Link
              href="/auth?mode=register"
              aria-label="Register"
              title="Register"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2962FF] w-11 h-11 sm:w-auto sm:h-auto sm:px-4 sm:py-2 text-xs font-semibold text-white hover:bg-[#1E53E5] transition-colors whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Register</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6 sm:space-y-8">
        {/* Compact Hero Header */}
        <motion.section
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-5"
        >
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
              <span>EUR/USD Exclusive</span>
              <span aria-hidden="true">·</span>
              <span>Seven AI Agents</span>
              <span aria-hidden="true">·</span>
              <span>MT5 Bridge</span>
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white text-balance leading-[1.08]">
              Autonomous EUR/USD copy trading.
            </h1>
          </div>

          <Link
            href="/auth?mode=register"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#2962FF] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1E53E5] transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
          >
            Open Terminal
            <ArrowRight className="w-4 h-4" />
          </Link>
        </motion.section>

        {/* Visual Showcase Bento Grid with Gentle Wave Motion */}
        <section className="grid lg:grid-cols-12 gap-5 items-stretch">
          {/* Dominant 16:9 Hero Frame */}
          <motion.div
            id="terminal-preview"
            initial={reducedMotion ? false : { opacity: 0, y: 16 }}
            animate={
              reducedMotion
                ? { opacity: 1 }
                : { opacity: 1, y: [0, -5, 0] }
            }
            transition={
              reducedMotion
                ? undefined
                : {
                    opacity: { duration: 0.5, ease: [0.16, 1, 0.3, 1] },
                    y: { duration: 9, repeat: Infinity, ease: 'easeInOut' },
                  }
            }
            className="lg:col-span-8 group relative aspect-[16/9] lg:aspect-auto lg:min-h-[420px] rounded-xl overflow-hidden border border-[#1E222D] bg-gradient-to-br from-[#131722] to-[#0B0E14]"
          >
            <Image
              src={heroTradingDeskImg}
              alt="TradeMaster AI institutional EUR/USD trading workstation"
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 66vw"
              referrerPolicy="no-referrer"
              className="object-cover transition-transform duration-700 group-hover:scale-[1.02]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B0E14]/90 via-[#0B0E14]/20 to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-xs text-[#94A3B8]">Central Trading Engine</div>
                <div className="text-base sm:text-lg font-semibold text-white">
                  Adaptive Scalping &amp; Intraday Execution
                </div>
              </div>
              <div className="text-xs font-mono text-[#089981]">
                Mandatory SL · Trailing Lock
              </div>
            </div>
          </motion.div>

          {/* Stacked Complementary 4:3 Cards */}
          <div className="lg:col-span-4 grid sm:grid-cols-2 lg:grid-cols-1 gap-5">
            <motion.div
              id="agents-preview"
              initial={reducedMotion ? false : { opacity: 0, y: 16 }}
              animate={
                reducedMotion
                  ? { opacity: 1 }
                  : { opacity: 1, y: [0, -4, 0] }
              }
              transition={
                reducedMotion
                  ? undefined
                  : {
                      opacity: { duration: 0.5, delay: 0.1 },
                      y: { duration: 10, delay: 1.5, repeat: Infinity, ease: 'easeInOut' },
                    }
              }
              className="group relative aspect-[4/3] lg:aspect-auto lg:min-h-[200px] rounded-xl overflow-hidden border border-[#1E222D] bg-gradient-to-br from-[#131722] to-[#0B0E14]"
            >
              <Image
                src={cardAiConsensusImg}
                alt="Seven AI trading agents geometric consensus formation"
                fill
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                referrerPolicy="no-referrer"
                className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B0E14]/90 via-[#0B0E14]/25 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4">
                <div className="text-sm font-semibold text-white">7-Agent Consensus</div>
                <div className="text-xs text-[#94A3B8]">Macro · Quant · Risk Gate</div>
              </div>
            </motion.div>

            <motion.div
              id="vault-preview"
              initial={reducedMotion ? false : { opacity: 0, y: 16 }}
              animate={
                reducedMotion
                  ? { opacity: 1 }
                  : { opacity: 1, y: [0, -4, 0] }
              }
              transition={
                reducedMotion
                  ? undefined
                  : {
                      opacity: { duration: 0.5, delay: 0.18 },
                      y: { duration: 11, delay: 3, repeat: Infinity, ease: 'easeInOut' },
                    }
              }
              className="group relative aspect-[4/3] lg:aspect-auto lg:min-h-[200px] rounded-xl overflow-hidden border border-[#1E222D] bg-gradient-to-br from-[#131722] to-[#0B0E14]"
            >
              <Image
                src={cardMt5VaultImg}
                alt="Encrypted MetaTrader 5 session vault hardware"
                fill
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                referrerPolicy="no-referrer"
                className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B0E14]/90 via-[#0B0E14]/25 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4">
                <div className="text-sm font-semibold text-white">Isolated MT5 Vault</div>
                <div className="text-xs text-[#94A3B8]">Free Demo · Live USDT Access</div>
              </div>
            </motion.div>
          </div>
        </section>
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
