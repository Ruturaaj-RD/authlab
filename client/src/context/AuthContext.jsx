import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  api,
  setCsrfToken,
  clearCsrfToken,
} from "../lib/api.js";

import { AuthContext } from "./auth-context.js";


// STEP 1: Create the context. Now done by auth-context.js


// STEP 2: Create the provider. It is a react Component just like LoginPage.
// This function provides shared authentication information to the components inside it.
export function AuthProvider({ children }) {

  // Shared authentication state.

  // stores the currently authenticated user's information.
  const [user, setUser] = useState(null);

  // Whether the application is checking an existing session.
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  // This prevents a logged-in user from being incorrectly redirected to /login
  // while the application is still checking their cookies.

  // Error while restoring an existing session.Did something prevent us from checking the session?
  const [sessionError, setSessionError] = useState(null);


  // STEP 3: Remove the authentication information currently stored in our React frontend.
  const clearSession = useCallback(() => {

    clearCsrfToken();

    setUser(null);

    setSessionError(null);

  }, []);

  // STEP 4: Restore an existing session when the app starts.
  useEffect(() => {

    const controller = new AbortController();

    async function restoreSession() {

      try {

        const response = await api.get(
          "/api/auth/me",
          {
            signal: controller.signal,
          }
        );

        // Restore CSRF token.
        setCsrfToken(response.data.csrfToken);

        // Restore authenticated user.
        setUser(response.data.user);

        setSessionError(null);

      } catch (error) {

        if (error.code === "ERR_CANCELED") {
          return;
        }

        // No valid session remains.
        if (error.response?.status === 401) {

          clearSession();

          return;
        }

        // Handle connection/server errors.
        clearCsrfToken();

        setUser(null);

        setSessionError(
          error.response?.data?.message ||
          "Unable to check your session. Please check your connection."
        );

      } finally {

        if (!controller.signal.aborted) {
          setIsCheckingSession(false);
        }

      }
    }

    restoreSession();

    return () => controller.abort();

  }, [clearSession]);


  // STEP 5: Login.
  const login = useCallback(async (credentials) => {

    const response = await api.post(
      "/api/auth/login",
      credentials,
      {
        skipAuthRefresh: true,
      }
    );

    // Store CSRF token in memory.
    setCsrfToken(response.data.csrfToken);

    // Update shared authenticated user.
    setUser(response.data.user);

    setSessionError(null);

    return response.data;

  }, []);


  // STEP 6: Logout from the current device.
  const logout = useCallback(async () => {

    await api.post(
      "/api/auth/logout",
      {},
      {
        skipAuthRefresh: true,
      }
    );

    // Clear local authentication state after success.
    clearSession();

  }, [clearSession]);


  // STEP 7: Logout from all devices.
  const logoutAll = useCallback(async () => {

    const response = await api.post(
      "/api/auth/logout-all",
      {}
    );

    clearSession();

    return response.data;

  }, [clearSession]);


  // STEP 8: Prepare shared context value.
  // This is where we decide exactly what information and functions the rest of
  // the application can access.
  const contextValue = useMemo(() => ({
    user,
    isCheckingSession,
    sessionError,
    login,
    logout,
    logoutAll,
    clearSession,
  }), [
    user,
    isCheckingSession,
    sessionError,
    login,
    logout,
    logoutAll,
    clearSession,
  ]);
  // Later one is dependency array of useMemo() [ ]


  // STEP 9: Make authentication state available to children.
  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );

}


// STEP 10: Custom hook for consuming AuthContext. Not done by this file now.
