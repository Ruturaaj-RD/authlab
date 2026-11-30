import {
  useEffect,
  useState,
} from "react";

import {
  Link,
  useNavigate,
} from "react-router";

import { api } from "../../lib/api.js";

import AuthLayout from "../../components/auth/AuthLayout.jsx";


function getVerificationTokenFromUrl() {

  const params = new URLSearchParams(
    window.location.hash.slice(1)
  );

  return params.get("token") || "";

}


function VerifyEmailPage() {

  const navigate = useNavigate();

  const [verificationToken] = useState(
    getVerificationTokenFromUrl
  );

  const [isSubmitting, setIsSubmitting] = useState(false);

  const [feedback, setFeedback] = useState({
    type: "",
    message: "",
  });


  // Remove the token from the visible URL.
  useEffect(() => {

    if (window.location.hash) {

      window.history.replaceState(
        null,
        document.title,
        window.location.pathname + window.location.search
      );

    }

  }, []);


  async function handleVerifyEmail() {

    setIsSubmitting(true);

    setFeedback({
      type: "",
      message: "",
    });

    try {

      const response = await api.post(
        "/api/auth/verify-email",
        {
          token: verificationToken,
        },
        {
          skipAuthRefresh: true,
        }
      );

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
          "Unable to verify your email address.",
      });

    } finally {

      setIsSubmitting(false);

    }

  }


  return (

    <AuthLayout
      title="Verify your email"
      description="Confirm that you have access to your registered email address."
    >

      {!verificationToken ? (

        <div className="space-y-5">

          <p className="text-sm text-red-400">
            The verification link is missing or invalid.
          </p>

          <Link
            to="/resend-verification"
            className="block rounded-lg bg-indigo-600 px-4 py-3 text-center font-semibold text-white hover:bg-indigo-500"
          >
            Request a new verification link
          </Link>

        </div>

      ) : (

        <div className="space-y-5">

          <p className="text-sm text-slate-400">
            Click the button below to verify your email address.
            Simply opening this page will not consume the verification token.
          </p>


          {feedback.message && (

            <div
              role="alert"
              className="rounded-lg border border-red-800 bg-red-950 p-3 text-sm text-red-400"
            >
              {feedback.message}
            </div>

          )}


          <button
            type="button"
            onClick={handleVerifyEmail}
            disabled={isSubmitting}
            className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >

            {isSubmitting ? "Verifying..." : "Verify email"}

          </button>


          <div className="text-center text-sm text-slate-400">

            <Link
              to="/resend-verification"
              className="font-medium text-indigo-400 hover:text-indigo-300"
            >
              Need another verification link?
            </Link>

          </div>

        </div>

      )}

    </AuthLayout>

  );

}

export default VerifyEmailPage;