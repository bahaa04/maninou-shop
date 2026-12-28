import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface AdminSession {
  token: string | null;
  signIn: (token: string) => void;
  signOut: () => void;
}

export const useAdminSession = create<AdminSession>()(
  persist(
    (set) => ({
      token: null,
      signIn: (token) => set({ token }),
      signOut: () => set({ token: null }),
    }),
    { name: 'mn-admin-session' },
  ),
);
