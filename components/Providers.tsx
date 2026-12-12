'use client';

import React from 'react';
import { ErrorBoundary } from './ErrorBoundary';
import { FirebaseProvider } from './FirebaseProvider';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ErrorBoundary>
      <FirebaseProvider>{children}</FirebaseProvider>
    </ErrorBoundary>
  );
}
