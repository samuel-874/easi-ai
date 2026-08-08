import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

/**
 * expo-secure-store adapter for Supabase auth session persistence.
 * On web we fall back to localStorage since SecureStore is unavailable.
 */
const ExpoSecureStoreAdapter = {
  getItem: (key: string) => {
    if (Platform.OS === 'web') {
      const value = localStorage.getItem(key);
      return Promise.resolve(value);
    }
    return SecureStore.getItemAsync(key);
  },
  setItem: (key: string, value: string) => {
    if (Platform.OS === 'web') {
      localStorage.setItem(key, value);
      return Promise.resolve();
    }
    return SecureStore.setItemAsync(key, value);
  },
  removeItem: (key: string) => {
    if (Platform.OS === 'web') {
      localStorage.removeItem(key);
      return Promise.resolve();
    }
    return SecureStore.deleteItemAsync(key);
  },
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: ExpoSecureStoreAdapter,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          first_name: string | null;
          last_name: string | null;
          phone: string | null;
          pin_hash: string | null;
          balance: number;
          account_number: string | null;
          bank_name: string;
          paystack_customer_code: string | null;
          paystack_dedicated_account: any | null;
          biometric_enabled: boolean;
          tier: string;
          created_at: string;
        };
      };
      chat_sessions: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          preview: string;
          tags: string[];
          is_archived: boolean;
          deleted_at: string | null;
          created_at: string;
          updated_at: string;
        };
      };
      transactions: {
        Row: {
          id: string;
          user_id: string;
          type: 'debit' | 'credit';
          name: string;
          bank: string;
          account_number: string | null;
          amount: number;
          category: string;
          category_icon: string;
          category_color: string;
          date: string;
          date_iso: string;
          reference: string;
          narration: string;
          balance_after: number;
          status: string;
          fee: number | null;
          created_at: string;
        };
      };
      ai_messages: {
        Row: {
          id: string;
          user_id: string;
          session_id: string | null;
          role: 'user' | 'assistant';
          type: string;
          content: string;
          data: any | null;
          deleted_at: string | null;
          created_at: string;
        };
      };
    };
  };
};
