import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { User, UserRole } from '@/types';
import { apiClient } from '@/lib/api-client';

interface AuthState {
  token: string | null;
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  
  // Actions
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => void;
  fetchUser: () => Promise<void>;
  clearError: () => void;
  
  // Permissions
  isAdmin: () => boolean;
  canDesign: () => boolean;
  canProduce: () => boolean;
  canPackage: () => boolean;
  canManageOrders: () => boolean;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,

      login: async (username: string, password: string) => {
        set({ isLoading: true, error: null });
        try {
          const response = await apiClient.post('/auth/login', { username, password });
          const { token, user } = response.data.data;
          
          set({
            token,
            user,
            isAuthenticated: true,
            isLoading: false,
          });
          
          // 保存token到localStorage（由persist中间件处理）
          return true;
        } catch (error: any) {
          set({
            error: error.response?.data?.error?.message || '登录失败',
            isLoading: false,
          });
          return false;
        }
      },

      logout: () => {
        set({
          token: null,
          user: null,
          isAuthenticated: false,
          error: null,
        });
      },

      fetchUser: async () => {
        try {
          const response = await apiClient.get('/auth/me');
          set({ user: response.data.data });
        } catch (error) {
          // 如果获取用户信息失败，登出
          get().logout();
        }
      },

      clearError: () => set({ error: null }),

      isAdmin: () => get().user?.role === 'admin',
      canDesign: () => get().user?.role === 'design' || get().user?.role === 'admin',
      canProduce: () => get().user?.role === 'production' || get().user?.role === 'admin',
      canPackage: () => get().user?.role === 'packaging' || get().user?.role === 'admin',
      canManageOrders: () => ['admin', 'design', 'production', 'packaging'].includes(get().user?.role || ''),
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({ token: state.token }),
    }
  )
);

// 初始化时设置axios的token
const initAuth = () => {
  const stored = localStorage.getItem('auth-storage');
  if (stored) {
    const { state } = JSON.parse(stored);
    if (state.token) {
      // 恢复认证状态
      useAuthStore.setState({ 
        token: state.token, 
        isAuthenticated: true 
      });
    }
  }
};

initAuth();
