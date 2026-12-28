import { create } from 'zustand';

interface ToastState {
  message: string;
  id: number;
  show: (message: string) => void;
  hide: () => void;
}

let timer = 0;

export const useToast = create<ToastState>()((set) => ({
  message: '',
  id: 0,
  show: (message) => {
    window.clearTimeout(timer);
    set((s) => ({ message, id: s.id + 1 }));
    timer = window.setTimeout(() => set({ message: '' }), 3200);
  },
  hide: () => set({ message: '' }),
}));
