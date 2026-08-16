import { create } from 'zustand';
import { api } from '../lib/api';
import { storage } from '../lib/storage';

interface User {
  id: number;
  email: string;
  fullName: string;
  role: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (token: string, user: User) => Promise<void>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  isLoading: true,
  login: async (token, user) => {
    await storage.setItem('token', token);
    set({ token, user, isLoading: false });
  },
  logout: async () => {
    await storage.removeItem('token');
    set({ token: null, user: null, isLoading: false });
  },
  checkAuth: async () => {
    set({ isLoading: true });
    try {
      const token = await storage.getItem('token');
      if (token) {
        // Assume API gateway routes /v1/auth to IAM service
        const res = await api.get('/v1/auth/me', {
          headers: { Authorization: `Bearer ${token}` }
        });
        set({ token, user: res.data, isLoading: false });
      } else {
        set({ token: null, user: null, isLoading: false });
      }
    } catch (error) {
      console.log('Auth check failed:', error);
      await storage.removeItem('token');
      set({ token: null, user: null, isLoading: false });
    }
  },
}));
