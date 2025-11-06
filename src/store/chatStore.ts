import { create } from 'zustand';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  isStreaming?: boolean; // Properti baru: Opsional untuk mode streaming
}

interface ChatState {
  messages: Message[];
  selectedModel: 'sonar' | 'sonar-pro' | 'sonar-reasoning';
  addMessage: (message: Message) => void;
  clearMessages: () => void;
  setSelectedModel: (model: 'sonar' | 'sonar-pro' | 'sonar-reasoning') => void;
  updateMessage: (id: string, updates: Partial<Message>) => void; // Action baru untuk update parsial (opsional, untuk efisiensi)
}

export const useChatStore = create<ChatState>((set) => ({
  messages: [],
  selectedModel: 'sonar',
  addMessage: (message) => set((state) => ({ messages: [...state.messages, message] })),
  clearMessages: () => set({ messages: [] }),
  setSelectedModel: (model) => set({ selectedModel: model }),
  updateMessage: (id, updates) =>
    set((state) => ({
      messages: state.messages.map((msg) => (msg.id === id ? { ...msg, ...updates } : msg)),
    })),
}));