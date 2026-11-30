import {
  Navigate,
  Outlet,
  useLocation,
} from "react-router";

import { useAuth } from "../../context/useAuth.js";

import LoadingScreen from "../common/LoadingScreen.jsx";


function ProtectedRoute({ requiredRole }) {

  // Get shared authentication information.
  const {
    user,
    isCheckingSession,
    sessionError,
  } = useAuth();

  // Remember the URL the user originally requested.
  const location = useLocation();


  // STEP 1: Wait until authentication checking finishes.
  if (isCheckingSession) {
    return <LoadingScreen />;
  }


  // STEP 2: Don't incorrectly redirect when the server
  // or network is unavailable.
  if (sessionError) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-white">

        <div className="max-w-md text-center">

          <h1 className="text-xl font-bold">
            Unable to verify your session
          </h1>

          <p className="mt-3 text-sm text-slate-400">
            {sessionError}
          </p>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 rounded-lg bg-indigo-600 px-5 py-3 font-semibold hover:bg-indigo-500"
          >
            Try again
          </button>

        </div>

      </main>
    );
  }


  // STEP 3: Redirect unauthenticated users to login.
  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location }}
      />
    );
  }


  // STEP 4: Check the required role, if one was specified.
  if (requiredRole && user.role !== requiredRole) {
    return (
      <Navigate
        to="/dashboard"
        replace
      />
    );
  }


  // STEP 5: Allow the matching child route to render.
  return <Outlet />;

}

export default ProtectedRoute;