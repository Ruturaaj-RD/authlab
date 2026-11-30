import axios from "axios";

// STEP 1: Backend configuration
const baseURL = import.meta.env.VITE_API_URL || "";
const apiOrigin = new URL(
  baseURL || window.location.origin
).origin;

// STEP 2: Create Axios instance
export const api = axios.create({
  baseURL,
  withCredentials: true,
});

// STEP 3: Shared state
let csrfToken = null;

// Following variable stores an ongoing access-token refresh operation.
let refreshPromise = null;

// Same but for CSRF token
let csrfRecoveryPromise = null;

// STEP 4: CSRF token management
export function setCsrfToken(token) {
  csrfToken = typeof token === "string" ? token : null;
}

export function clearCsrfToken() {
  csrfToken = null;
}

// STEP 5: Request interceptor
api.interceptors.request.use((config) => {
  const method = (config.method ?? "get").toUpperCase();

  const changesState = ["POST", "PUT", "PATCH", "DELETE"].includes(method);

  // new URL(url, base) is the syntax of URL constructor
  // If config.url is full url - second argument is ignored.
  const requestUrl = new URL(
    config.url ?? "",
    config.baseURL || baseURL || window.location.origin
  );

  // Attach CSRF token only to state-changing requests directed to our own backend.
  if (changesState && requestUrl.origin === apiOrigin && csrfToken) {
    config.headers = config.headers ?? {};
    config.headers["X-CSRF-Token"] = csrfToken;
  }

  return config;
});

// STEP 6: Response interceptor
api.interceptors.response.use(

  // When the backend responds successfully, Axios passes the response through unchanged.
  (response) => response,

  async (error) => {
    const originalRequest = error.config;

    // CASE A: Recover from an outdated CSRF token
    if (
      error.response?.status === 403 &&
      error.response.data?.code === "CSRF_TOKEN_INVALID" &&
      originalRequest &&
      !originalRequest._csrfRetry
    ) {
      originalRequest._csrfRetry = true;

      try {
        if (!csrfRecoveryPromise) {
          csrfRecoveryPromise = api
            .get("/api/auth/me")
            // if promise becomes successfull, whatever data comes use it
            .then(({ data }) => {
              setCsrfToken(data.csrfToken);
            })
            .finally(() => {
              csrfRecoveryPromise = null;
            });
        }

        await csrfRecoveryPromise;

        return api(originalRequest);

      } catch (recoveryError) {
        return Promise.reject(recoveryError);
      }
    }

    // CASE B: Handle expired access token
    const requestUrl = originalRequest?.url ?? "";

    // not all 401 responses should trigger automatic refresh.
    const isAuthEndpoint = [
      "/api/auth/login",
      "/api/auth/register",
      "/api/auth/refresh",
      "/api/auth/logout",
    ].some((endpoint) => requestUrl.endsWith(endpoint));

    if (
      error.response?.status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      originalRequest.skipAuthRefresh ||
      isAuthEndpoint
    ) {
      return Promise.reject(error);
    }

    // Prevent infinite retry
    originalRequest._retry = true;

    try {
      // Prevent multiple simultaneous refresh requests
      if (!refreshPromise) {
        refreshPromise = axios
          .post(
            `${baseURL}/api/auth/refresh`,
            {},
            {
              withCredentials: true,
            }
          )
          .finally(() => {
            refreshPromise = null;
          });
      }

      const refreshResponse = await refreshPromise;

      // Save the new CSRF token returned by the backend
      setCsrfToken(refreshResponse.data.csrfToken);

      // Retry the original request
      return api(originalRequest);

    } catch (refreshError) {
      return Promise.reject(refreshError);
    }
  }
);