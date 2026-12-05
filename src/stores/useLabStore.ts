import { create } from "zustand";
import type { ModuleId, PerspectiveFilter } from "@/data/modules";

export type LabView = "overview" | ModuleId;
export type ChatDockMode = "docked" | "drawer";

const VIEW_ORDER: readonly LabView[] = ["overview", 0, 1, 2, 3, 4, 5];

interface LabUiState {
  activeView: LabView;
  perspective: PerspectiveFilter;
  presentationMode: boolean;
  sidebarOpen: boolean;
  opsDrawerOpen: boolean;
  chatDrawerOpen: boolean;
  chatDockMode: ChatDockMode;
  commandPaletteOpen: boolean;
  setActiveView: (view: LabView) => void;
  nextView: () => void;
  prevView: () => void;
  setPerspective: (perspective: PerspectiveFilter) => void;
  togglePresentationMode: () => void;
  setSidebarOpen: (open: boolean) => void;
  setOpsDrawerOpen: (open: boolean) => void;
  setChatDrawerOpen: (open: boolean) => void;
  setChatDockMode: (mode: ChatDockMode) => void;
  toggleChatDockMode: () => void;
  setCommandPaletteOpen: (open: boolean) => void;
}

export const useLabStore = create<LabUiState>((set) => ({
  activeView: "overview",
  perspective: "all",
  presentationMode: false,
  sidebarOpen: true,
  opsDrawerOpen: false,
  chatDrawerOpen: false,
  chatDockMode: "docked",
  commandPaletteOpen: false,

  setActiveView: (activeView) => set({ activeView }),

  nextView: () =>
    set((state) => {
      const idx = VIEW_ORDER.indexOf(state.activeView);
      const next = VIEW_ORDER[Math.min(VIEW_ORDER.length - 1, idx + 1)];
      return { activeView: next };
    }),

  prevView: () =>
    set((state) => {
      const idx = VIEW_ORDER.indexOf(state.activeView);
      const prev = VIEW_ORDER[Math.max(0, idx - 1)];
      return { activeView: prev };
    }),

  setPerspective: (perspective) => set({ perspective }),

  togglePresentationMode: () =>
    set((state) => ({
      presentationMode: !state.presentationMode,
      sidebarOpen: state.presentationMode ? true : false,
    })),

  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  setOpsDrawerOpen: (opsDrawerOpen) => set({ opsDrawerOpen }),
  setChatDrawerOpen: (chatDrawerOpen) =>
    set((state) => ({
      chatDrawerOpen,
      sidebarOpen:
        chatDrawerOpen &&
        state.chatDockMode === "docked" &&
        typeof window !== "undefined" &&
        window.innerWidth < 1440
          ? false
          : state.sidebarOpen,
    })),
  setChatDockMode: (chatDockMode) => set({ chatDockMode }),
  toggleChatDockMode: () =>
    set((state) => ({
      chatDockMode: state.chatDockMode === "docked" ? "drawer" : "docked",
    })),
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
}));
