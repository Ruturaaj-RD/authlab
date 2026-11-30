import { useState } from "react";
import { Link, useNavigate } from "react-router";

import { api } from "../../lib/api.js";
import { useAuth } from "../../context/useAuth.js";

function ChangePasswordPage() {
  const { clearSession } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    currentPassword: "",
    newPassword: "",
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const [feedback, setFeedback] = useState({
    type: "",
    message: "",
  });

  function handleChange(event) {
    const { name, value } = event.target;

    setFormData((currentData) => ({
      ...currentData,
      [name]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setIsSubmitting(true);

    setFeedback({
      type: "",
      message: "",
    });

    try {
      const response = await api.patch(
        "/api/auth/change-password",
        formData
      );

      // The backend invalidated existing sessions.
      // Clear the current frontend authentication state too.
      clearSession();

      navigate("/login", {
        replace: true,
        state: {
          message:
            response.data.message ||
            "Password changed successfully. Please log in again.",
        },
      });
    } catch (error) {
      setFeedback({
        type: "error",
        message:
          error.response?.data?.message ||
          "Unable to change your password. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-white">

      <section className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-2xl sm:p-10">

        <p className="text-sm font-bold tracking-[4px] text-indigo-400">
          AUTHLAB
        </p>

        <h1 className="mt-6 text-3xl font-bold">
          Change password
        </h1>

        <p className="mt-3 text-sm text-slate-400">
          Confirm your current password before choosing a new one.
          Changing your password will sign out all existing sessions.
        </p>

        <form
          onSubmit={handleSubmit}
          className="mt-8 space-y-5"
        >

          <div>
            <label
              htmlFor="currentPassword"
              className="mb-2 block text-sm font-medium text-slate-300"
            >
              Current password
            </label>

            <input
              id="currentPassword"
              name="currentPassword"
              type="password"
              value={formData.currentPassword}
              onChange={handleChange}
              required
              maxLength={128}
              autoComplete="current-password"
              placeholder="Enter your current password"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label
              htmlFor="newPassword"
              className="mb-2 block text-sm font-medium text-slate-300"
            >
              New password
            </label>

            <input
              id="newPassword"
              name="newPassword"
              type="password"
              value={formData.newPassword}
              onChange={handleChange}
              required
              minLength={12}
              maxLength={128}
              autoComplete="new-password"
              placeholder="Enter your new password"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-indigo-500"
            />
          </div>

          {feedback.message && (
            <p
              role="alert"
              className="text-sm text-red-400"
            >
              {feedback.message}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? "Updating..." : "Update password"}
          </button>

        </form>

        <Link
          to="/dashboard"
          className="mt-6 block text-center text-sm font-medium text-indigo-400 hover:text-indigo-300"
        >
          Back to dashboard
        </Link>

      </section>

    </main>
  );
}

export default ChangePasswordPage;