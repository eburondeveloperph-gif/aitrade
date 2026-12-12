import React, { Suspense } from 'react';
import { AuthScreen } from '@/components/AuthScreen';

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center text-sm text-[#94A3B8]">
          Loading authentication...
        </div>
      }
    >
      <AuthScreen />
    </Suspense>
  );
}
