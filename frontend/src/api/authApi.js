import api from './client';

export const authApi = {
  login: (credentials) => api.post('/auth/login', credentials),
  register: (payload) => api.post('/auth/register', payload),
  loginDemo: () => api.post('/auth/demo'),
  loginDemoAdmin: () => api.post('/auth/demo-admin'),
  loginWithGoogle: (credential) => api.post('/auth/google', { credential }),
  getCurrentUser: () => api.get('/auth/me'),
};
