import { create } from "zustand";

interface UiState {
  /** Distraction-free reading: hides all app chrome. */
  focusMode: boolean;
  setFocusMode: (focusMode: boolean) => void;
}

export const useUi = create<UiState>()((set) => ({
  focusMode: false,
  setFocusMode: (focusMode) => set({ focusMode }),
}));
