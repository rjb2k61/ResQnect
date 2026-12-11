import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Profile } from '../types/db';
import { DEMO_PERSONAS } from '../lib/demoStore';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface AuthContextValue {
  profile: Profile | null;
  loading: boolean;
  authError: string | null;
  isLiveMode: boolean;
  signIn: (email: string, password?: string) => Promise<void>;
  signInPersona: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEMO_STORAGE_KEY = 'resqnect_preview_email';
const DEMO_USER_PASSWORD =
  (import.meta.env.VITE_DEMO_USER_PASSWORD as string | undefined)?.trim() ||
  'ResQnectDemo!2026';

async function fetchVerifiedProfile(userId: string): Promise<{
  profile: Profile | null;
  error: string | null;
}> {
  if (!supabase) return { profile: null, error: 'Supabase is not configured.' };

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    return { profile: null, error: `Unable to load operator profile: ${error.message}` };
  }
  if (!data) {
    return {
      profile: null,
      error: 'No operator profile is linked to this account. Contact District Control.',
    };
  }
  const typed = data as Profile;
  if (!typed.verified) {
    return {
      profile: null,
      error: 'Your operator account is pending verification by District Control.',
    };
  }
  return { profile: typed, error: null };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      const savedEmail = localStorage.getItem(DEMO_STORAGE_KEY);
      if (savedEmail) {
        const persona = DEMO_PERSONAS.find((p) => p.email === savedEmail);
        if (persona) setProfile(persona.profile);
      }
      setLoading(false);
      return;
    }

    let active = true;

    async function hydrateSession() {
      if (!supabase) return;
      try {
        const { data, error } = await supabase.auth.getSession();
        if (!active) return;
        if (error || !data.session?.user) {
          setProfile(null);
          setLoading(false);
          return;
        }
        const res = await fetchVerifiedProfile(data.session.user.id);
        if (!active) return;
        setProfile(res.profile);
        setAuthError(res.error);
      } catch (err) {
        if (!active) return;
        setProfile(null);
        setAuthError(err instanceof Error ? err.message : 'Failed to verify session.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void hydrateSession();

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'SIGNED_OUT' || !session?.user) {
        setProfile(null);
        setLoading(false);
        return;
      }
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        void fetchVerifiedProfile(session.user.id).then((res) => {
          if (!active) return;
          setProfile(res.profile);
          setAuthError(res.error);
          setLoading(false);
        });
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function signIn(email: string, password?: string) {
    setAuthError(null);
    const trimmedEmail = email.trim();

    if (!isSupabaseConfigured || !supabase) {
      const persona = DEMO_PERSONAS.find(
        (p) => p.email.toLowerCase() === trimmedEmail.toLowerCase(),
      );
      if (!persona) {
        throw new Error('Enter one of the seeded *.demo operator accounts or select a persona.');
      }
      localStorage.setItem(DEMO_STORAGE_KEY, persona.email);
      setProfile(persona.profile);
      return;
    }

    if (!password) {
      throw new Error('Enter your operator password.');
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: trimmedEmail,
      password,
    });
    if (error || !data.user) {
      throw new Error(error?.message || 'Invalid email or password.');
    }

    const res = await fetchVerifiedProfile(data.user.id);
    if (!res.profile) {
      await supabase.auth.signOut();
      setProfile(null);
      setAuthError(res.error);
      throw new Error(res.error ?? 'Operator profile is missing or unverified.');
    }

    setProfile(res.profile);
  }

  async function signInPersona(email: string) {
    if (!isSupabaseConfigured || !supabase) {
      const persona = DEMO_PERSONAS.find((p) => p.email === email);
      if (!persona) return;
      localStorage.setItem(DEMO_STORAGE_KEY, persona.email);
      setProfile(persona.profile);
      return;
    }

    await signIn(email, DEMO_USER_PASSWORD);
  }

  async function signOut() {
    setAuthError(null);
    if (!isSupabaseConfigured || !supabase) {
      localStorage.removeItem(DEMO_STORAGE_KEY);
      setProfile(null);
      return;
    }
    await supabase.auth.signOut();
    setProfile(null);
  }

  return (
    <AuthContext.Provider
      value={{
        profile,
        loading,
        authError,
        isLiveMode: isSupabaseConfigured,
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
