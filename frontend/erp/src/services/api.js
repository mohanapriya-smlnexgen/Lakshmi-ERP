
import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

const api = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  headers: {
    "Content-Type": "application/json",
  },
});

// Separate axios instance for refresh
const refreshClient = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  headers: {
    "Content-Type": "application/json",
  },
});

let refreshPromise = null;


// ==========================================
// REQUEST INTERCEPTOR
// ==========================================

api.interceptors.request.use(
  (config) => {

    const accessToken = localStorage.getItem("access_token");

    if (accessToken) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${accessToken}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);


// ==========================================
// RESPONSE INTERCEPTOR
// ==========================================

api.interceptors.response.use(

  (response) => response,

  async (error) => {

    const originalRequest = error.config;

    if (!originalRequest) {
      return Promise.reject(error);
    }

    // Handle only 401
    if (error.response?.status !== 401) {
      return Promise.reject(error);
    }

    // Prevent infinite retry
    if (originalRequest._retry) {
      return Promise.reject(error);
    }

    // Do not refresh login or refresh requests
    if (
      originalRequest.url?.includes("/auth/login/") ||
      originalRequest.url?.includes("/auth/token/refresh/")
    ) {
      return Promise.reject(error);
    }

    const refreshToken = localStorage.getItem("refresh_token");

    if (!refreshToken) {
      clearAuth();
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {

      // If refresh already running, reuse it
      if (!refreshPromise) {

        refreshPromise = refreshClient.post(
          "/auth/token/refresh/",
          {
            refresh: refreshToken,
          }
        ).then((response) => {

          const newAccessToken = response.data.access;

          if (!newAccessToken) {
            throw new Error("New access token not received");
          }

          localStorage.setItem(
            "access_token",
            newAccessToken
          );

          return newAccessToken;

        }).catch((refreshError) => {

          clearAuth();

          throw refreshError;

        }).finally(() => {

          refreshPromise = null;

        });
      }

      const newAccessToken = await refreshPromise;

      originalRequest.headers =
        originalRequest.headers || {};

      originalRequest.headers.Authorization =
        `Bearer ${newAccessToken}`;

      return api(originalRequest);

    } catch (refreshError) {

      return Promise.reject(refreshError);

    }

  }
);


// ==========================================
// CLEAR AUTH
// ==========================================

export const clearAuth = () => {

  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");

  localStorage.removeItem("user");
  localStorage.removeItem("organization");

  if (window.location.pathname !== "/login") {
    window.location.href = "/login";
  }

};


// ==========================================
// CREATE SUB ORGANIZATION USER
// ==========================================

export const createSubOrgUser = async (orgId, payload) => {

  const response = await api.post(
    `/organizations/${orgId}/create-user/`,
    payload
  );

  return response.data;

};


export default api;
