import { useState } from "react";
import { Link, useNavigate } from "react-router";

import { useAuth } from "../../context/useAuth.js";

function DashboardPage() {
  const { user, logout, logoutAll } = useAuth();
  const navigate = useNavigate();

  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const [feedback, setFeedback] = useState({
    type: "",
    message: "",
  });

  async function handleLogout() {
    setFeedback({
      type: "",
      message: "",
    });

    setIsLoggingOut(true);

    try {
      await logout();

      navigate("/login", {
        replace: true,
        state: {
          message: "You have logged out successfully.",
        },
      });
    } catch (error) {
      setFeedback({
        type: "error",
        message:
          error.response?.data?.message ||
          "Logout failed. Please try again.",
      });
    } finally {
      setIsLoggingOut(false);
    }
  }

  async function handleLogoutAll() {
    setFeedback({
      type: "",
      message: "",
    });
    setIsLoggingOut(true);

    try {
      const result = await logoutAll();

      navigate("/login", {
        replace: true,
        state: {
          message: `Logged out from all devices. ${result.revokedSessions} active sessions revoked.`,
        },
      });
    } catch (error) {
      setFeedback({
        type: "error",
        message:
          error.response?.data?.message ||
          "Unable to log out from all devices.",
      });
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-white">

      <section className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-2xl sm:p-10">

        <p className="text-sm font-bold tracking-[4px] text-indigo-400">
          AUTHLAB
        </p>

        <div className="mt-8">

          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-indigo-600 text-2xl font-bold">
            {user.name.charAt(0).toUpperCase()}
          </div>

          <h1 className="text-3xl font-bold">
            Welcome, {user.name}!
          </h1>

          <p className="mt-2 text-slate-400">
            You are successfully authenticated.
          </p>

        </div>

        {/* Account information */}

        <div className="mt-8 space-y-4 rounded-xl border border-slate-800 bg-slate-950 p-5">

          <div>
            <p className="text-xs text-slate-500">
              NAME
            </p>

            <p className="mt-1 font-medium">
              {user.name}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">
              EMAIL
            </p>

            <p className="mt-1 font-medium">
              {user.email}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">
              ROLE
            </p>

            <span className="mt-2 inline-flex rounded-full border border-emerald-800 bg-emerald-950 px-3 py-1 text-sm text-emerald-400">
              {user.role}
            </span>
          </div>

        </div>

        {/* Authentication status */}

        <div className="mt-6 rounded-lg border border-emerald-900 bg-emerald-950/40 p-4 text-sm text-emerald-400">

          <p className="font-semibold">
            Authentication successful
          </p>

          <p className="mt-1 text-emerald-500/80">
            Your backend verified your access token and retrieved your account information.
          </p>

        </div>

        {/* Password change */}

        <div className="mt-6 rounded-xl border border-slate-800 bg-slate-950 p-5">

          <h2 className="text-lg font-bold text-white">
            Change password
          </h2>

          <p className="mt-2 text-sm text-slate-400">
            Confirm your current password before choosing a new one.
            Changing your password will sign out all existing sessions.
          </p>

          <Link
            to="/change-password"
            className="mt-6 block rounded-lg border border-indigo-800 bg-indigo-950/30 px-4 py-3 text-center font-semibold text-indigo-300 transition hover:bg-indigo-950"
          >
            Change password
          </Link>

        </div>

        {/* Admin navigation */}

        {user.role === "admin" && (
          <Link
            to="/admin"
            className="mt-6 block rounded-lg border border-purple-800 bg-purple-950/30 px-4 py-3 text-center font-semibold text-purple-300 transition hover:bg-purple-950"
          >
            Open Admin Overview
          </Link>
        )}

        {/* Feedback messages */}

        {feedback.message && (
          <div
            role="alert"
            className="mt-6 rounded-lg border border-red-800 bg-red-950 p-4 text-sm text-red-400"
          >
            {feedback.message}
          </div>
        )}

        {/* Logout controls */}

        <div className="mt-8 grid gap-3">

          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="w-full rounded-lg border border-red-800 bg-red-950/40 px-4 py-3 font-semibold text-red-400 transition hover:bg-red-950 disabled:opacity-50"
          >
            Log out
          </button>

          <button
            type="button"
            onClick={handleLogoutAll}
            disabled={isLoggingOut}
            className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
          >
            Log out from all devices
          </button>

        </div>

      </section>

    </main>
  );
}

export default DashboardPage;