import { useState } from "react";

import {
  Link,
  useNavigate,
} from "react-router";

import { api } from "../../lib/api.js";

import AuthLayout from "../../components/auth/AuthLayout.jsx";


function RegisterPage() {

  const navigate = useNavigate();


  // Local form state.
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
  });


  // Submission state.
  const [isSubmitting, setIsSubmitting] = useState(false);


  // Feedback.
  const [feedback, setFeedback] = useState({
    type: "",
    message: "",
  });


  // STEP 1: Handle input changes.
  function handleChange(event) {

    const { name, value } = event.target;

    setFormData((currentData) => ({
      ...currentData,
      [name]: value,
    }));

  }


  // STEP 2: Submit registration.
  async function handleSubmit(event) {

    event.preventDefault();

    setIsSubmitting(true);

    setFeedback({
      type: "",
      message: "",
    });

    try {

      const response = await api.post(
        "/api/auth/register",
        formData,
        {
          skipAuthRefresh: true,
        }
      );


      // Registration succeeded.
      // Send the user to the login page.
      navigate("/login", {
        replace: true,

        state: {
          message:
            response.data.message ||
            "Account created successfully. Please verify your email before logging in.",
        },
      });

    } catch (error) {

      const errors = error.response?.data?.errors;

      const validationErrors = errors
        ?.map((item) => `${item.field}: ${item.message}`)
        .join(" | ");

      setFeedback({
        type: "error",
        message:
          validationErrors ||
          error.response?.data?.message ||
          "Unable to create your account. Please try again.",
      });

    } finally {

      setIsSubmitting(false);

    }

  }


  return (

    <AuthLayout
      title="Create account"
      description="Create your AuthLab account to get started."
    >

      <form
        onSubmit={handleSubmit}
        className="space-y-5"
      >

        {/* Full name */}
        <div>

          <label
            htmlFor="name"
            className="mb-2 block text-sm font-medium text-slate-300"
          >
            Full name
          </label>

          <input
            id="name"
            name="name"
            type="text"
            value={formData.name}
            onChange={handleChange}
            placeholder="Enter your name"
            required
            maxLength={100}
            autoComplete="name"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none transition focus:border-indigo-500"
          />

        </div>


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
            placeholder="Minimum 12 characters"
            required
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none transition focus:border-indigo-500"
          />

        </div>


        {/* Feedback */}
        {feedback.message && (

          <div
            role="alert"
            className="rounded-lg border border-red-800 bg-red-950 p-3 text-sm text-red-400"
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

          {isSubmitting ? "Please wait..." : "Create account"}

        </button>

      </form>


      {/* Login navigation */}
      <div className="mt-8 text-center text-sm text-slate-400">

        Already have an account?

        <Link
          to="/login"
          className="ml-2 font-semibold text-indigo-400 hover:text-indigo-300"
        >
          Log in
        </Link>

      </div>

    </AuthLayout>

  );

}

export default RegisterPage;