import { create } from "zustand";

type AppState = {
  /** Set once Supabase auth is wired; the splash routes to the main tabs when true. */
  isSignedIn: boolean;
  hasSeenWelcome: boolean;
  setSignedIn: (value: boolean) => void;
  markWelcomeSeen: () => void;
};

export const useAppStore = create<AppState>((set) => ({
  isSignedIn: false,
  hasSeenWelcome: false,
  setSignedIn: (value) => set({ isSignedIn: value }),
  markWelcomeSeen: () => set({ hasSeenWelcome: true }),
}));
