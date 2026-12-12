'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from '@/lib/firebase';
import { BOOTSTRAP_ADMIN_EMAIL } from '@/lib/constants';
import { OperationType, handleFirestoreError } from '@/lib/firestore-errors';
import { UserProfile } from '@/lib/types';

interface FirebaseContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  isEmailVerified: boolean;
  profileLoading: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshUserVerification: () => Promise<boolean>;
  updateUserPreferences: (patch: Partial<UserProfile>) => Promise<void>;
  logout: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdminDoc, setIsAdminDoc] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setProfile(null);
        setIsAdminDoc(false);
        setProfileLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  const uid = firebaseUser?.uid ?? null;
  const email = firebaseUser?.email ?? '';
  const emailVerified = Boolean(firebaseUser?.emailVerified);
  const displayName = firebaseUser?.displayName ?? '';

  useEffect(() => {
    if (!authReady || !uid) return;

    let unsubProfile: (() => void) | undefined;
    let active = true;

    const bootstrapAndListen = async () => {
      setProfileLoading(true);
      const userRef = doc(db, 'users', uid);
      const isBootstrapAdmin =
        email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase() && emailVerified;

      try {
        if (isBootstrapAdmin) {
          const adminRef = doc(db, 'admins', uid);
          const adminSnap = await getDoc(adminRef);
          if (!adminSnap.exists()) {
            await setDoc(adminRef, {
              uid,
              email,
              createdAt: serverTimestamp(),
            });
          }
          if (active) setIsAdminDoc(true);
        } else {
          try {
            const adminSnap = await getDoc(doc(db, 'admins', uid));
            if (active) setIsAdminDoc(adminSnap.exists());
          } catch {
            if (active) setIsAdminDoc(false);
          }
        }

        if (emailVerified) {
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            await setDoc(userRef, {
              uid,
              email,
              displayName: displayName || email.split('@')[0] || 'Trader',
              role: isBootstrapAdmin ? 'admin' : 'member',
              membershipStatus: isBootstrapAdmin ? 'active_live' : 'demo_free',
              orderAmountUsd: 250,
              pendingOrderAmountUsd: 250,
              copyTradingActive: false,
              copyTradingState: 'idle',
              dailyLossLimitPct: 3,
              monthlyLossLimitPct: 10,
              profitProtectionPct: 65,
              dailyProfitTargetUsd: 500,
              soundEnabled: true,
              soundVolume: 0.7,
              pushEnabled: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
      }

      if (!active) return;

      unsubProfile = onSnapshot(
        userRef,
        (snapshot) => {
          if (snapshot.exists()) {
            setProfile(snapshot.data() as UserProfile);
          } else {
            setProfile(null);
          }
          setProfileLoading(false);
        },
        (err) => {
          setProfileLoading(false);
          handleFirestoreError(err, OperationType.GET, `users/${uid}`);
        }
      );
    };

    void bootstrapAndListen();

    return () => {
      active = false;
      if (unsubProfile) unsubProfile();
    };
  }, [authReady, uid, email, emailVerified, displayName]);

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signInWithEmail = useCallback(async (userEmail: string, password: string) => {
    await signInWithEmailAndPassword(auth, userEmail.trim(), password);
  }, []);

  const registerWithEmail = useCallback(
    async (userEmail: string, password: string, name: string) => {
      const cred = await createUserWithEmailAndPassword(auth, userEmail.trim(), password);
      if (name.trim()) {
        await updateProfile(cred.user, { displayName: name.trim().slice(0, 100) });
      }
      await sendEmailVerification(cred.user);
    },
    []
  );

  const resendVerificationEmail = useCallback(async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  }, []);

  const refreshUserVerification = useCallback(async () => {
    if (!auth.currentUser) return false;
    await reload(auth.currentUser);
    const verified = auth.currentUser.emailVerified;
    if (verified) {
      setFirebaseUser({ ...auth.currentUser } as User);
    }
    return verified;
  }, []);

  const updateUserPreferences = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (!uid) return;
      try {
        await updateDoc(doc(db, 'users', uid), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [uid]
  );

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const isAdmin =
    Boolean(emailVerified) &&
    (email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase() ||
      isAdminDoc ||
      profile?.role === 'admin');

  return (
    <FirebaseContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        isAdmin,
        isEmailVerified: emailVerified,
        profileLoading,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        resendVerificationEmail,
        refreshUserVerification,
        updateUserPreferences,
        logout,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase() {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
