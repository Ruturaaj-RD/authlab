import { useState } from "react";

import {
  Link,
  useLocation,
  useNavigate,
} from "react-router";

import { useAuth } from "../../context/useAuth.js";

import AuthLayout from "../../components/auth/AuthLayout.jsx";


function LoginPage() {

  // Shared authentication function.
  const { login } = useAuth();

  // Navigation tools.
  const navigate = useNavigate();

  const location = useLocation();


  // Local form state.
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });


  // Form submission state.
  const [isSubmitting, setIsSubmitting] = useState(false);


  // Feedback message.
  const [feedback, setFeedback] = useState({
    type: location.state?.message ? "success" : "",
    message: location.state?.message || "",
  });


  // STEP 1: Handle input changes.
  function handleChange(event) {

    const { name, value } = event.target;

    setFormData((currentData) => ({
      ...currentData,
      [name]: value,
    }));

  }


  // STEP 2: Submit login.
  async function handleSubmit(event) {

    event.preventDefault();

    setIsSubmitting(true);

    setFeedback({
      type: "",
      message: "",
    });

    try {

      // Authenticate through AuthContext.
      await login(formData);


      // Recover the originally requested URL.
      const from = location.state?.from;

      const requestedPath =
        typeof from?.pathname === "string" &&
          from.pathname.startsWith("/") &&
          !from.pathname.startsWith("//")
          ? `${from.pathname}${from.search || ""}${from.hash || ""}`
          : "/dashboard";


      // Navigate after successful login.
      navigate(requestedPath, {
        replace: true,
      });

    } catch (error) {

      setFeedback({
        type: "error",
        message:
          error.response?.data?.message ||
          "Unable to log in. Please try again.",
      });

    } finally {

      setIsSubmitting(false);

    }

  }


  return (

    <AuthLayout
      title="Welcome back"
      description="Sign in to your AuthLab account."
    >

      <form
        onSubmit={handleSubmit}
        className="space-y-5"
      >

        {/* Email */}
        <div>

          <label
            htmlFor="email"
            className="mb-2 block text-sm font-medium text-slate-300"
          >
            Email address
          </label>

          <input
            id="email"
            name="email"
            type="email"
            value={formData.email}
            onChange={handleChange}
            placeholder="you@example.com"
            required
            maxLength={254}
            autoComplete="email"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none transition focus:border-indigo-500"
          />

        </div>


        {/* Password */}
        <div>

          <label
            htmlFor="password"
            className="mb-2 block text-sm font-medium text-slate-300"
          >
            Password
          </label>

          <input
            id="password"
            name="password"
            type="password"
            value={formData.password}
            onChange={handleChange}
            placeholder="Enter your password"
            required
            maxLength={128}
            autoComplete="current-password"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none transition focus:border-indigo-500"
          />

        </div>


        {/* Feedback */}
        {feedback.message && (

          <div
            role={feedback.type === "error" ? "alert" : "status"}
            className={`rounded-lg border p-3 text-sm ${feedback.type === "success"
              ? "border-emerald-800 bg-emerald-950 text-emerald-400"
              : "border-red-800 bg-red-950 text-red-400"
              }`}
          >

            {feedback.message}

          </div>

        )}


        {/* Submit */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
        >

          {isSubmitting ? "Please wait..." : "Log in"}

        </button>


        {/* Forgot password */}
        {/* Account recovery links */}
        <div className="flex flex-row justify-between items-end gap-3">

          <Link
            to="/forgot-password"
            className="text-sm font-medium text-indigo-400 hover:text-indigo-300"
          >
            Forgot password?
          </Link>

          <Link
            to="/resend-verification"
            className="text-sm font-medium text-indigo-400 hover:text-indigo-300"
          >
            Resend verification email
          </Link>

        </div>

      </form>


      {/* Registration navigation */}
      <div className="mt-8 text-center text-sm text-slate-400">

        Don't have an account?

        <Link
          to="/register"
          className="ml-2 font-semibold text-indigo-400 hover:text-indigo-300"
        >
          Register
        </Link>

      </div>

    </AuthLayout>

  );

}

export default LoginPage;