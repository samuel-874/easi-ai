import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from './supabase';

// ─── Types ────────────────────────────────────────────────────────────────────
export interface UserProfile {
  id: string;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  pin_hash: string | null;
  balance: number;
  account_number: string | null;
  bank_name: string | null;
  paystack_customer_code: string | null;
  paystack_dedicated_account: any | null;
  biometric_enabled: boolean;
  tier: string;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  session: Session | null;
  isLoading: boolean;
  signUp: (
    email: string,
    password: string,
    meta: { firstName: string; lastName: string; phone: string; pin?: string }
  ) => Promise<{ error: any | null; session: Session | null }>;
  signIn: (email: string, password: string) => Promise<{ error: any | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updatePin: (pin: string) => Promise<{ error: any | null }>;
}

// ─── Context ──────────────────────────────────────────────────────────────────
const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// ─── Provider ─────────────────────────────────────────────────────────────────
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Guard: prevents onAuthStateChange from overwriting the optimistic profile
  // that signUp() sets immediately after upserting the profile row.
  const signUpInProgressRef = useRef(false);

  const fetchProfile = useCallback(async (userId: string) => {
    console.log("[EXPO LOG][SUPABASE] Fetching profile for userId:", userId);
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .single();

    if (error) {
      console.error("[EXPO LOG][SUPABASE] Error fetching profile:", error.message);
    } else if (data) {
      console.log("[EXPO LOG][SUPABASE] Profile loaded successfully for user:", data.id);
      setProfile(data as UserProfile);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user) {
      console.log("[EXPO LOG][AUTH] Refreshing profile for active user:", user.id);
      await fetchProfile(user.id);
    }
  }, [user, fetchProfile]);

  useEffect(() => {
    console.log("[EXPO LOG][AUTH] Initializing session check with Supabase auth...");
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      console.log("[EXPO LOG][AUTH] Initial session restored:", session ? session.user.id : "No active session");
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) fetchProfile(session.user.id);
      setIsLoading(false);
    });

    // Listen for auth state changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      console.log("[EXPO LOG][AUTH] Auth state changed event:", event, "User ID:", session?.user?.id);
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        // Skip fetchProfile during signup — signUp() handles it with an
        // optimistic update to prevent the pin modal race condition.
        if (!signUpInProgressRef.current) {
          await fetchProfile(session.user.id);
        }
      } else {
        setProfile(null);
      }
      setIsLoading(false);
    });

    return () => subscription.unsubscribe();
  }, [fetchProfile]);

  const signUp = async (
    email: string,
    password: string,
    meta: { firstName: string; lastName: string; phone: string; pin?: string }
  ) => {
    console.log("[EXPO LOG][AUTH] Calling Supabase auth.signUp for email:", email);
    signUpInProgressRef.current = true;
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          first_name: meta.firstName,
          last_name: meta.lastName,
          phone: meta.phone,
        },
      },
    });

    if (error) {
      console.error("[EXPO LOG][AUTH] Supabase signUp failed:", error.message);
      signUpInProgressRef.current = false;
      return { error, session: null };
    }

    // Create profile row in Supabase with pin_hash saved immediately
    if (data.user) {
      console.log("[EXPO LOG][SUPABASE] Creating profiles database row for user:", data.user.id);
      const profilePayload = {
        id: data.user.id,
        first_name: meta.firstName,
        last_name: meta.lastName,
        phone: meta.phone,
        pin_hash: meta.pin ?? null,
        tier: "Tier 1",
      };

      await supabase.from("profiles").upsert(profilePayload);

      // Set profile state IMMEDIATELY (optimistic) to prevent the pin modal
      // from flashing. Without this, onAuthStateChange's fetchProfile() can
      // load a stale profile row (without pin_hash) before the upsert above
      // has propagated, causing isPinMissing to briefly become true.
      setProfile({
        ...profilePayload,
        balance: 0,
        account_number: null,
        bank_name: null,
        paystack_customer_code: null,
        paystack_dedicated_account: null,
        biometric_enabled: false,
      } as UserProfile);

      // Also fetch the canonical server state (picks up any DB-trigger defaults)
      await fetchProfile(data.user.id);
    }

    signUpInProgressRef.current = false;
    return { error: null, session: data.session ?? null };
  };

  const signIn = async (email: string, password: string) => {
    console.log("[EXPO LOG][AUTH] Calling Supabase signInWithPassword for email:", email);
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) {
      console.error("[EXPO LOG][AUTH] Supabase signInWithPassword failed:", error.message);
    } else {
      console.log("[EXPO LOG][AUTH] Supabase signInWithPassword succeeded.");
    }
    return { error };
  };

  const signOut = async () => {
    console.log("[EXPO LOG][AUTH] Signing out user from Supabase...");
    await supabase.auth.signOut();
    setProfile(null);
  };

  const updatePin = async (pin: string) => {
    if (!user) return { error: new Error("User not logged in") };

    console.log("[EXPO LOG][SUPABASE] Updating PIN in profiles for user:", user.id);
    const { error } = await supabase
      .from("profiles")
      .update({ pin_hash: pin })
      .eq("id", user.id);

    if (error) {
      console.error("[EXPO LOG][SUPABASE] Update PIN failed:", error.message);
    } else {
      console.log("[EXPO LOG][SUPABASE] PIN updated successfully.");
      await fetchProfile(user.id);
    }

    return { error };
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        session,
        isLoading,
        signUp,
        signIn,
        signOut,
        refreshProfile,
        updatePin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
