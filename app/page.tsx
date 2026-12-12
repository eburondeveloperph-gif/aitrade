import { ErrorBoundary } from '@/components/ErrorBoundary';
import { FirebaseProvider } from '@/components/FirebaseProvider';
import { TradeMasterApp } from '@/components/TradeMasterApp';

export default function HomePage() {
  return (
    <ErrorBoundary>
      <FirebaseProvider>
        <TradeMasterApp />
      </FirebaseProvider>
    </ErrorBoundary>
  );
}
