'use client';

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

export function SubtleWaveBackdrop() {
  const reducedMotion = useReducedMotion();

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden opacity-85"
    >
      <motion.svg
        viewBox="0 0 1440 420"
        preserveAspectRatio="none"
        className="absolute -top-12 left-[-8%] w-[116%] h-[360px]"
        animate={
          reducedMotion
            ? undefined
            : {
                x: [0, -28, 0],
                y: [0, 6, 0],
              }
        }
        transition={{
          duration: 14,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      >
        <path
          d="M0,180 C240,120 480,240 720,180 C960,120 1200,240 1440,180"
          fill="none"
          stroke="rgba(41, 98, 255, 0.16)"
          strokeWidth="1.25"
        />
        <path
          d="M0,220 C260,275 520,145 780,210 C1040,275 1260,155 1440,210"
          fill="none"
          stroke="rgba(8, 153, 129, 0.12)"
          strokeWidth="1"
        />
      </motion.svg>

      <motion.svg
        viewBox="0 0 1440 320"
        preserveAspectRatio="none"
        className="absolute top-[42%] left-[-10%] w-[120%] h-[220px]"
        animate={
          reducedMotion
            ? undefined
            : {
                x: [0, 22, 0],
                y: [0, 4, 0],
              }
        }
        transition={{
          duration: 16,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      >
        <path
          d="M0,140 C360,95 720,185 1080,140 C1260,118 1360,152 1440,136"
          fill="none"
          stroke="rgba(41, 98, 255, 0.08)"
          strokeWidth="1"
        />
      </motion.svg>

      <motion.svg
        viewBox="0 0 1440 320"
        preserveAspectRatio="none"
        className="absolute bottom-0 left-[-6%] w-[112%] h-[240px]"
        animate={
          reducedMotion
            ? undefined
            : {
                x: [0, 24, 0],
                y: [0, -5, 0],
              }
        }
        transition={{
          duration: 18,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      >
        <path
          d="M0,160 C320,95 640,225 960,155 C1200,105 1340,175 1440,145"
          fill="none"
          stroke="rgba(41, 98, 255, 0.12)"
          strokeWidth="1"
        />
        <path
          d="M0,210 C360,255 720,135 1080,205 C1260,240 1380,185 1440,200"
          fill="none"
          stroke="rgba(148, 163, 184, 0.08)"
          strokeWidth="1"
        />
      </motion.svg>
    </div>
  );
}
