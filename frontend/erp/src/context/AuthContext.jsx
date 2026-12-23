
import React, {
  createContext,
  useState,
  useContext,
  useEffect,
  useCallback,
} from "react";

import api, { clearAuth } from "../services/api";

const AuthContext = createContext(null);

export const useAuth = () => {

  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used within an AuthProvider"
    );
  }

  return context;
};


const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;


export const AuthProvider = ({ children }) => {

  const [user, setUser] = useState(null);

  const [organization, setOrganization] = useState(null);

  const [loading, setLoading] = useState(true);

  const [isAuthenticated, setIsAuthenticated] = useState(false);

  const [csrfToken, setCsrfToken] = useState("");


  // ==========================================
  // GET CSRF TOKEN (OPTIONAL)
  // ==========================================

  const getCsrfToken = useCallback(async () => {

    try {

      const response = await fetch(
        `${API_BASE_URL}/api/auth/csrf-token/`
      );

      if (response.ok) {

        const data = await response.json();

        setCsrfToken(data.csrfToken || "");

        return data.csrfToken;

      }

    } catch (error) {

      console.error("CSRF fetch error:", error);

    }

    return "";

  }, []);


  // ==========================================
  // CHECK AUTH STATUS
  // ==========================================

  const checkAuthStatus = useCallback(async () => {

    const accessToken = localStorage.getItem("access_token");

    const refreshToken = localStorage.getItem("refresh_token");

    // No tokens → user is logged out
    if (!accessToken && !refreshToken) {

      setUser(null);
      setOrganization(null);
      setIsAuthenticated(false);

      return false;
    }

    try {

      // Axios automatically attaches JWT
      // If access expired, interceptor refreshes it
      const response = await api.get(
        "/auth/current-user/"
      );

      const data = response.data;

      if (data.success) {

        setUser(data.user);
        setOrganization(data.organization);

        setIsAuthenticated(true);

        return true;

      }

      setUser(null);
      setOrganization(null);
      setIsAuthenticated(false);

      return false;

    } catch (error) {

      console.error(
        "Auth status check failed:",
        error.response?.data || error.message
      );

      setUser(null);
      setOrganization(null);
      setIsAuthenticated(false);

      return false;

    }

  }, []);


  // ==========================================
  // LOGIN
  // ==========================================

  const login = async (credentials) => {

    try {

      const response = await api.post(
        "/auth/login/",
        credentials
      );

      const data = response.data;

      if (!data.success) {

        return {
          success: false,
          error: data.error || "Login failed",
        };

      }

      // Validate tokens
      if (!data.access || !data.refresh) {

        return {
          success: false,
          error: "Authentication tokens missing from server",
        };

      }

      // Save tokens
      localStorage.setItem(
        "access_token",
        data.access
      );

      localStorage.setItem(
        "refresh_token",
        data.refresh
      );

      // Update React state
      setUser(data.user);
      setOrganization(data.organization);

      setIsAuthenticated(true);

      return {
        success: true,
        user: data.user,
        organization: data.organization,
      };

    } catch (error) {

      console.error(
        "Login error:",
        error.response?.data || error.message
      );

      return {
        success: false,
        error:
          error.response?.data?.error ||
          "Network error. Please try again.",
      };

    }

  };


  // ==========================================
  // LOGOUT
  // ==========================================

  const logout = async () => {

    const refreshToken = localStorage.getItem("refresh_token");

    try {

      if (refreshToken) {

        // Send refresh token to blacklist
        await api.post(
          "/auth/logout/",
          {
            refresh: refreshToken,
          }
        );

      }

    } catch (error) {

      console.error(
        "Logout API error:",
        error.response?.data || error.message
      );

    } finally {

      // Always clear frontend authentication
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");

      localStorage.removeItem("user");
      localStorage.removeItem("organization");

      setUser(null);
      setOrganization(null);

      setIsAuthenticated(false);

      window.location.href = "/login";

    }

  };


  // ==========================================
  // EMPLOYEE LOGOUT
  // ==========================================

  const employeeLogout = async () => {

    await logout();

  };


  // ==========================================
  // INITIAL AUTH CHECK
  // ==========================================

  useEffect(() => {

    let mounted = true;

    const init = async () => {

      try {

        await checkAuthStatus();

      } finally {

        if (mounted) {
          setLoading(false);
        }

      }

    };

    init();

    return () => {
      mounted = false;
    };

  }, [checkAuthStatus]);


  // ==========================================
  // CONTEXT VALUE
  // ==========================================

  const value = {

    user,
    organization,

    isAuthenticated,
    loading,

    csrfToken,

    login,
    logout,

    checkAuthStatus,
    getCsrfToken,

    employeeLogout,

  };


  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );

};
