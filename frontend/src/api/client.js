import axios from 'axios';

export const AUTH_TOKEN_KEY = 'logistics_auth_token';
export const AUTH_USER_KEY = 'logistics_auth_user';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 75000,
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    let message = 'An unexpected error occurred. Please try again.';
    let validationErrors = null;

    if (error.response) {
      if (
        error.response.status === 401 &&
        !error.config?.url?.includes('/auth/')
      ) {
        localStorage.removeItem(AUTH_TOKEN_KEY);
        localStorage.removeItem(AUTH_USER_KEY);
        window.dispatchEvent(new Event('auth:expired'));
      }

      if (error.response.data) {
        if (typeof error.response.data === 'string') {
          message = error.response.data;
        } else {
          message = error.response.data.message || error.response.data.error || message;
          validationErrors = error.response.data.validationErrors || null;
        }
      }
    } else if (error.request) {
      message = 'Service is temporarily starting up or unreachable. Please wait 20–30 seconds and try again.';
    }

    const customError = new Error(message);
    customError.validationErrors = validationErrors;
    customError.status = error.response ? error.response.status : null;
    return Promise.reject(customError);
  }
);

export default api;
