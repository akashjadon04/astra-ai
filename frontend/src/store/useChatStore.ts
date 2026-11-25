import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

export type MessageRole = "user" | "astra" | "system";
export type EngineMode =
  | "flash"
  | "thinking"
  | "pulse"
  | "mind"
  | "apex"
  | "cowork"
  | "vision"
  | "exam"
  | "knowledge";
export type PluginMode = "agent" | "image" | "code" | "deepseek" | null;
export type CanvasType = "code" | "ui" | "chart" | null;
export type ImageTier = "quick" | "studio" | "cinematic";

export interface Attachment {
  id: string;
  type: "image" | "pdf" | "document" | "audio" | string;
  url?: string;
  data?: string;
  name: string;
  sizeBytes?: number;
}

export interface MessageMetrics {
  tokensUsed?: number;
  latencyMs?: number;
  modelId?: string;
}

export interface Message {
  id: string;
  role: MessageRole;
  content: string;
  thought?: string;
  imagePayload?: string;
  engine?: string;
  attachments?: Attachment[];
  agentSteps?: string[];
  hasCanvas?: boolean;
  canvasType?: CanvasType;
  canvasData?: string;
  pluginUsed?: PluginMode;
  metrics?: MessageMetrics;
  modelName?: string;
  timestamp: number;
  pinned?: boolean;
  rating?: "up" | "down";
}

export interface UserProfile {
  name: string;
  email: string;
  avatarUrl?: string;
}

export interface ChatHistoryItem {
  id: string;
  title: string;
  created_at: string;
}

interface ChatState {
  user: UserProfile | null;
  setUser: (user: UserProfile | null) => void;

  devMode: boolean;
  setDevMode: (enabled: boolean) => void;

  currentChatId: string | null;
  setCurrentChatId: (id: string | null) => void;
  chatHistory: ChatHistoryItem[];
  setChatHistory: (chats: ChatHistoryItem[]) => void;
  addChatToHistory: (chat: ChatHistoryItem) => void;
  renameChatInHistory: (chatId: string, title: string) => void;
  deleteChatFromHistory: (chatId: string) => void;

  messages: Message[];
  addMessage: (msg: Omit<Message, "id" | "timestamp"> & { id?: string; timestamp?: number }) => void;
  updateMessage: (id: string, updates: Partial<Message>) => void;
  setMessages: (msgs: Message[]) => void;
  clearMessages: () => void;

  activeEngine: EngineMode;
  setActiveEngine: (engine: EngineMode) => void;
  activePlugin: PluginMode;
  setActivePlugin: (plugin: PluginMode) => void;
  isWebSearchActive: boolean;
  setWebSearchActive: (isActive: boolean) => void;

  imageTier: ImageTier;
  setImageTier: (tier: ImageTier) => void;

  isSidebarOpen: boolean;
  toggleSidebar: () => void;
  isSettingsOpen: boolean;
  setSettingsOpen: (isOpen: boolean) => void;

  isCanvasOpen: boolean;
  activeCanvasData: string | null;
  activeCanvasType: CanvasType;
  openCanvas: (data: string, type: CanvasType) => void;
  closeCanvas: () => void;

  canvasHistory: string[];
  canvasHistoryIndex: number;
  pushCanvasHistory: (code: string) => void;
  navigateCanvasHistory: (direction: "prev" | "next") => void;

  userTier: "free" | "pro" | "ultra" | "infinite";
  tokensLeft: number;
  setUserTier: (tier: "free" | "pro" | "ultra" | "infinite") => void;
  setTokensLeft: (n: number) => void;
  deductTokens: (amount: number) => void;
}

export const useChatStore = create<ChatState>()(
  persist(
    (set) => ({
      user: null,
      setUser: (user) =>
        set((state) => {
          const isMasterAdmin = user?.email === "mk074377@gmail.com";
          const isDifferentUser = Boolean(state.user?.email && user?.email && state.user.email !== user.email);
          const isLoggedOut = Boolean(state.user && !user);

          const updates: Partial<ChatState> = {
            user,
            userTier: isMasterAdmin ? "infinite" : "free",
            tokensLeft: isMasterAdmin ? 999999999 : state.tokensLeft,
          };

          if (isDifferentUser || isLoggedOut) {
            updates.messages = [];
            updates.chatHistory = [];
            updates.currentChatId = null;
            updates.isCanvasOpen = false;
            updates.activeCanvasData = null;
            updates.canvasHistory = [];
            updates.canvasHistoryIndex = -1;
          }

          return updates;
        }),

      devMode: false,
      setDevMode: (enabled) => set({ devMode: enabled }),

      currentChatId: null,
      setCurrentChatId: (id) => set({ currentChatId: id }),
      chatHistory: [],
      setChatHistory: (chats) => set({ chatHistory: chats }),
      addChatToHistory: (chat) =>
        set((state) => ({
          chatHistory: [chat, ...state.chatHistory.filter((c) => c.id !== chat.id)],
        })),
      renameChatInHistory: (chatId, title) =>
        set((state) => ({
          chatHistory: state.chatHistory.map((c) => (c.id === chatId ? { ...c, title } : c)),
        })),
      deleteChatFromHistory: (chatId) =>
        set((state) => ({
          chatHistory: state.chatHistory.filter((c) => c.id !== chatId),
          currentChatId: state.currentChatId === chatId ? null : state.currentChatId,
          messages: state.currentChatId === chatId ? [] : state.messages,
        })),

      messages: [],
      addMessage: (msg) =>
        set((state) => ({
          messages: [
            ...state.messages,
            {
              ...msg,
              id: msg.id || `msg_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
              timestamp: msg.timestamp || Date.now(),
              metrics: msg.metrics || {
                tokensUsed: Math.ceil((msg.content || "").length / 4),
                latencyMs: 0,
                modelId: state.activeEngine,
              },
            },
          ],
        })),
      updateMessage: (id, updates) =>
        set((state) => ({
          messages: state.messages.map((msg) => (msg.id === id ? { ...msg, ...updates } : msg)),
        })),
      setMessages: (msgs) => set({ messages: msgs }),
      clearMessages: () =>
        set({
          messages: [],
          isCanvasOpen: false,
          activePlugin: null,
          currentChatId: null,
          canvasHistory: [],
          canvasHistoryIndex: -1,
        }),

      activeEngine: "flash",
      setActiveEngine: (engine) => set({ activeEngine: engine }),
      activePlugin: null,
      setActivePlugin: (plugin) => set({ activePlugin: plugin }),
      isWebSearchActive: false,
      setWebSearchActive: (isActive) => set({ isWebSearchActive: isActive }),

      imageTier: "cinematic",
      setImageTier: (tier) => set({ imageTier: tier }),

      isSidebarOpen: true,
      toggleSidebar: () => set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),
      isSettingsOpen: false,
      setSettingsOpen: (isOpen) => set({ isSettingsOpen: isOpen }),

      isCanvasOpen: false,
      activeCanvasData: null,
      activeCanvasType: null,
      openCanvas: (data, type) => set({ isCanvasOpen: true, activeCanvasData: data, activeCanvasType: type }),
      closeCanvas: () => set({ isCanvasOpen: false, activeCanvasData: null, activeCanvasType: null }),

      canvasHistory: [],
      canvasHistoryIndex: -1,
      pushCanvasHistory: (code) =>
        set((state) => {
          const newHistory = [...state.canvasHistory.slice(0, state.canvasHistoryIndex + 1), code];
          return { canvasHistory: newHistory, canvasHistoryIndex: newHistory.length - 1 };
        }),
      navigateCanvasHistory: (direction) =>
        set((state) => {
          const newIndex =
            direction === "prev"
              ? Math.max(0, state.canvasHistoryIndex - 1)
              : Math.min(state.canvasHistory.length - 1, state.canvasHistoryIndex + 1);
          const code = state.canvasHistory[newIndex];
          return {
            canvasHistoryIndex: newIndex,
            activeCanvasData: code || state.activeCanvasData,
          };
        }),

      userTier: "free",
      tokensLeft: 50000,
      setUserTier: (tier) => set({ userTier: tier }),
      setTokensLeft: (n) => set({ tokensLeft: n }),
      deductTokens: (amount) =>
        set((state) => ({
          tokensLeft: state.userTier === "infinite" ? state.tokensLeft : Math.max(0, state.tokensLeft - amount),
        })),
    }),
    {
      name: "astra-os-v5-store",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        messages: state.messages,
        currentChatId: state.currentChatId,
        activeEngine: state.activeEngine,
        user: state.user,
        userTier: state.userTier,
        tokensLeft: state.tokensLeft,
        devMode: state.devMode,
        chatHistory: state.chatHistory,
        imageTier: state.imageTier,
        isWebSearchActive: state.isWebSearchActive,
      }),
    }
  )
);
