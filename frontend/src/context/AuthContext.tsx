import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Profile } from '../types/db';
import { DEMO_PERSONAS } from '../lib/demoStore';

interface AuthContextValue {
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string) => Promise<void>;
  signInPersona: (email: string) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEMO_STORAGE_KEY = 'resqnect_preview_email';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const savedEmail = localStorage.getItem(DEMO_STORAGE_KEY);
    if (savedEmail) {
      const persona = DEMO_PERSONAS.find((p) => p.email === savedEmail);
      if (persona) setProfile(persona.profile);
    }
    setLoading(false);
  }, []);

  async function signIn(email: string) {
    const persona = DEMO_PERSONAS.find(
      (p) => p.email.toLowerCase() === email.trim().toLowerCase(),
    );
    if (!persona) {
      throw new Error('Enter one of the seeded *.demo operator accounts or select a persona.');
    }
    localStorage.setItem(DEMO_STORAGE_KEY, persona.email);
    setProfile(persona.profile);
  }

  function signInPersona(email: string) {
    const persona = DEMO_PERSONAS.find((p) => p.email === email);
    if (!persona) return;
    localStorage.setItem(DEMO_STORAGE_KEY, persona.email);
    setProfile(persona.profile);
  }

  async function signOut() {
    localStorage.removeItem(DEMO_STORAGE_KEY);
    setProfile(null);
  }

  return (
    <AuthContext.Provider
      value={{
        profile,
        loading,
        signIn,
        signInPersona,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
