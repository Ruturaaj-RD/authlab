import {
  useEffect,
  useState,
} from "react";

import {
  Link,
  useNavigate,
} from "react-router";

import { api } from "../../lib/api.js";

import { useAuth } from "../../context/useAuth.js";

import AuthLayout from "../../components/auth/AuthLayout.jsx";


function getResetTokenFromUrl() {

  const params = new URLSearchParams(
    window.location.hash.slice(1)
  );

  return params.get("token") || "";

}


function ResetPasswordPage() {

  const navigate = useNavigate();

  const { clearSession } = useAuth();


  // Extract token before the URL fragment is removed.
  const [resetToken] = useState(getResetTokenFromUrl);


  const [password, setPassword] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);

  const [feedback, setFeedback] = useState({
    type: "",
    message: "",
  });


  // Remove the sensitive token from the visible URL.
  useEffect(() => {

    if (window.location.hash) {

      window.history.replaceState(
        null,
        document.title,
        window.location.pathname + window.location.search
      );

    }

  }, []);


  async function handleSubmit(event) {

    event.preventDefault();

    setIsSubmitting(true);

    setFeedback({
      type: "",
      message: "",
    });

    try {

      const response = await api.post(
        "/api/auth/reset-password",
        {
          token: resetToken,
          password,
        },
        {
          skipAuthRefresh: true,
        }
      );


      // Backend has invalidated existing sessions
      // and cleared the current authentication cookies.
      clearSession();


      navigate("/login", {
        replace: true,

        state: {
          message: response.data.message,
        },
      });

    } catch (error) {

      setFeedback({
        type: "error",
        message:
          error.response?.data?.message ||
          "Unable to reset your password.",
      });

    } finally {

      setIsSubmitting(false);

    }

  }


  return (

    <AuthLayout
      title="Reset password"
      description="Choose a new password for your AuthLab account."
    >

      {!resetToken ? (

        <div className="space-y-5">

          <p className="text-sm text-red-400">
            The password-reset link is missing or invalid.
            Please request a new reset link.
          </p>

          <Link
            to="/forgot-password"
            className="block rounded-lg bg-indigo-600 px-4 py-3 text-center font-semibold text-white hover:bg-indigo-500"
          >
            Request a new link
          </Link>

        </div>

      ) : (

        <form
          onSubmit={handleSubmit}
          className="space-y-5"
        >

          <div>

            <label
              htmlFor="password"
              className="mb-2 block text-sm font-medium text-slate-300"
            >
              New password
            </label>

            <input
              id="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Minimum 12 characters"
              required
              minLength={12}
              maxLength={128}
              autoComplete="new-password"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-indigo-500"
            />

          </div>


          {feedback.message && (

            <div
              role="alert"
              className="rounded-lg border border-red-800 bg-red-950 p-3 text-sm text-red-400"
            >
              {feedback.message}
            </div>

          )}


          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {isSubmitting ? "Updating..." : "Reset password"}
          </button>

        </form>

      )}

    </AuthLayout>

  );

}

export default ResetPasswordPage;