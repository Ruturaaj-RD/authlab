import { useState } from "react";

import { Link } from "react-router";

import { api } from "../../lib/api.js";

import AuthLayout from "../../components/auth/AuthLayout.jsx";


function ResendVerificationPage() {

  const [email, setEmail] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);

  const [feedback, setFeedback] = useState({
    type: "",
    message: "",
  });


  async function handleSubmit(event) {

    event.preventDefault();

    setIsSubmitting(true);

    setFeedback({
      type: "",
      message: "",
    });

    try {

      const response = await api.post(
        "/api/auth/resend-verification",
        {
          email,
        },
        {
          skipAuthRefresh: true,
        }
      );

      setFeedback({
        type: "success",
        message: response.data.message,
      });

    } catch (error) {

      setFeedback({
        type: "error",
        message:
          error.response?.data?.message ||
          "Unable to process your request. Please try again.",
      });

    } finally {

      setIsSubmitting(false);

    }

  }


  return (

    <AuthLayout
      title="Resend verification"
      description="Request another email verification link."
    >

      <form
        onSubmit={handleSubmit}
        className="space-y-5"
      >

        <div>

          <label
            htmlFor="email"
            className="mb-2 block text-sm font-medium text-slate-300"
          >
            Email address
          </label>

          <input
            id="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            required
            maxLength={254}
            autoComplete="email"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-indigo-500"
          />

        </div>


        {feedback.message && (

          <div
            role="status"
            className="rounded-lg border border-emerald-800 bg-emerald-950 p-3 text-sm text-emerald-400"
          >
            {feedback.message}
          </div>

        )}


        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          {isSubmitting ? "Please wait..." : "Send verification link"}
        </button>

      </form>


      <div className="mt-8 text-center text-sm text-slate-400">

        Already verified?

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

export default ResendVerificationPage;