import axios from 'axios';
import { resolveApiMediaPayload } from './media';

export const AUTH_TOKEN_KEY = 'agora_auth_token';
export const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'https://agoraapp-d6agawh0bpchc5aj.eastus-01.azurewebsites.net/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  if (token && config.headers && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    if (
      response.data !== undefined &&
      !(response.data instanceof Blob) &&
      !(response.data instanceof ArrayBuffer)
    ) {
      response.data = resolveApiMediaPayload(response.data, API_BASE_URL);
    }
    return response;
  },
  (error) => {
    const url = error.config?.url || '';
    const isAuthCheckOrLogin =
      url.includes('/users/me') ||
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/confirm-email') ||
      url.includes('/auth/forgot-password') ||
      url.includes('/auth/reset-password');

    if (error.response?.status === 401 && !isAuthCheckOrLogin) {
      localStorage.removeItem(AUTH_TOKEN_KEY);
      console.warn('Sessão expirada. Redirecionando para o login...');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;