import { useEffect, useState } from "react";
import {
  api,
  setCsrfToken,
  clearCsrfToken
} from "./lib/api.js";


function App() {

  // Login or registration mode
  const [mode, setMode] = useState("register");


  // Currently authenticated user
  const [user, setUser] = useState(null);


  // Check existing session when application starts
  const [isCheckingSession, setIsCheckingSession] = useState(true);


  // Form data
  const [formData, setFormData] = useState({

    name: "",

    email: "",

    password: "",

  });


  // Form submission state
  const [isSubmitting, setIsSubmitting] = useState(false);


  // Feedback message
  const [feedback, setFeedback] = useState({

    type: "",

    message: "",

  });

  // Admin Related States
  const [adminOverview, setAdminOverview] = useState(null);

  const [isLoadingAdminOverview, setIsLoadingAdminOverview] = useState(false);

  const [adminError, setAdminError] = useState("");

  const [resetToken, setResetToken] = useState("");

  const [verificationToken, setVerificationToken] = useState("");

  const [passwordChangeData, setPasswordChangeData] = useState({
    currentPassword: "",
    newPassword: "",
  });

  const [passwordChangeFeedback, setPasswordChangeFeedback] = useState({
    type: "",
    message: "",
  });


  // STEP 1: Restore existing authentication on page load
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

        setCsrfToken(response.data.csrfToken);
        setUser(response.data.user);


      } catch (error) {


        if (error.code === "ERR_CANCELED") {
          return;
        }


        // No valid session remains

        if (error.response?.status === 401) {

          setUser(null);

          return;

        }


        setFeedback({

          type: "error",

          message:
            error.response?.data?.message ||
            "Unable to check your session. Please check your connection.",

        });


      } finally {

        if (!controller.signal.aborted) {

          setIsCheckingSession(false);

        }

      }

    }

    restoreSession();


    return () => controller.abort();

  }, []);

  useEffect(() => {

    // Normal users don't need admin data

    if (!user || user.role !== "admin") {

      setAdminOverview(null);

      setAdminError("");

      setIsLoadingAdminOverview(false);

      return;

    }


    const controller = new AbortController();


    async function loadAdminOverview() {

      setIsLoadingAdminOverview(true);

      setAdminError("");


      try {

        const response = await api.get(

          "/api/admin/overview",

          {

            signal: controller.signal,

          }

        );


        setAdminOverview(response.data);

      } catch (error) {

        if (error.code === "ERR_CANCELED") {
          return;
        }


        if (error.response?.status === 401) {

          setUser(null);

          return;

        }


        setAdminError(

          error.response?.data?.message ||

          "Unable to load admin information."

        );

      } finally {

        if (!controller.signal.aborted) {

          setIsLoadingAdminOverview(false);

        }

      }

    }


    loadAdminOverview();


    return () => controller.abort();

  }, [user]);

  useEffect(() => {
    const hash = window.location.hash;

    if (!hash.startsWith("#reset-password?")) {
      return;
    }

    const query = hash.slice(hash.indexOf("?") + 1);
    const params = new URLSearchParams(query);

    const token = params.get("token");

    if (!token) {
      setFeedback({
        type: "error",
        message: "Invalid password reset link.",
      });

      return;
    }

    setResetToken(token);
    setMode("reset-password");

    // Remove the token from the visible URL after reading it.
    window.history.replaceState(
      null,
      document.title,
      window.location.pathname + window.location.search
    );

  }, []);

  useEffect(() => {
    const hash = window.location.hash;

    if (!hash.startsWith("#verify-email?")) {
      return;
    }

    const query = hash.slice(hash.indexOf("?") + 1);

    const params = new URLSearchParams(query);

    const token = params.get("token");

    if (!token) {
      setFeedback({
        type: "error",
        message: "Invalid verification link.",
      });

      return;
    }

    setVerificationToken(token);
    setMode("verify-email");

    // Remove the token from the visible URL.
    window.history.replaceState(
      null,
      document.title,
      window.location.pathname + window.location.search
    );

  }, []);


  // STEP 2: Handle input changes
  function handleChange(event) {

    const { name, value } = event.target;

    setFormData((currentData) => ({

      ...currentData,

      [name]: value,

    }));

  }

  // This works just like your existing handleChange() function, 
  // but updates the password-change form's state.
  function handleSecurityPasswordInput(event) {
    const { name, value } = event.target;

    setPasswordChangeData((currentData) => ({
      ...currentData,
      [name]: value,
    }));
  }

  async function handleChangePassword(event) {
    event.preventDefault();

    setIsSubmitting(true);

    setPasswordChangeFeedback({
      type: "",
      message: "",
    });

    try {
      const response = await api.patch(
        "/api/auth/change-password",
        passwordChangeData
      );

      // Remove the CSRF token from memory.
      clearCsrfToken();

      // The backend has also cleared the authentication cookies.
      setUser(null);

      setAdminOverview(null);
      setAdminError("");

      setPasswordChangeData({
        currentPassword: "",
        newPassword: "",
      });

      setMode("login");

      setFeedback({
        type: "success",
        message: response.data.message,
      });

    } catch (error) {
      setPasswordChangeFeedback({
        type: "error",
        message:
          error.response?.data?.message ||
          "Unable to change your password. Please try again.",
      });

    } finally {
      setIsSubmitting(false);
    }
  }


  // STEP 3: Switch between register and login
  function switchMode() {

    setMode((currentMode) =>
      currentMode === "register" ? "login" : "register"
    );

    setFeedback({

      type: "",

      message: "",

    });

    setFormData((currentData) => ({

      ...currentData,

      password: "",

    }));

  }



  // STEP 4: Submit registration or login
  async function handleSubmit(event) {

    event.preventDefault();

    setIsSubmitting(true);

    setFeedback({

      type: "",

      message: "",

    });


    const endpoint = mode === "register"
      ? "register"
      : "login";


    const payload = mode === "register"
      ? formData
      : {
        email: formData.email,
        password: formData.password,
      };


    try {
      const response = await api.post(

        `/api/auth/${endpoint}`,

        payload,

        {

          skipAuthRefresh: true,

        }

      );


      const data = response.data;

      // Registration successful
      if (mode === "register") {

        setFeedback({

          type: "success",

          message: "Account created successfully! Please check your email and verify your account before logging in.",

        });

        setMode("login");

      }


      // Login successful

      else {
        setCsrfToken(data.csrfToken);

        setUser(data.user);

      }


      // Clear password

      setFormData((currentData) => ({

        ...currentData,

        password: "",

      }));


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

          error.message ||

          "Something went wrong.",

      });

    }

    finally {

      setIsSubmitting(false);

    }

  }

  async function handleLogout() {

    try {

      await api.post(

        "/api/auth/logout",

        {},

        {

          skipAuthRefresh: true,

        }

      );

      // Clear CSRF token from memory
      clearCsrfToken();

      // Remove authenticated user from React state

      setUser(null);


      // Remove administrator information

      setAdminOverview(null);

      setAdminError("");


      // Return to login mode

      setMode("login");


      // Clear old form details

      setFormData({

        name: "",

        email: "",

        password: "",

      });


      setFeedback({

        type: "success",

        message: "You have logged out successfully.",

      });


    } catch (error) {

      setFeedback({

        type: "error",

        message:
          error.response?.data?.message ||
          "Logout failed. Please try again.",

      });

    }

  }

  async function handleLogoutAll() {

    try {

      const response = await api.post(

        "/api/auth/logout-all",

        {}

      );

      clearCsrfToken();

      setUser(null);

      setAdminOverview(null);

      setAdminError("");


      setMode("login");


      setFormData({

        name: "",

        email: "",

        password: "",

      });


      setFeedback({

        type: "success",

        message:
          `Logged out from all devices. ${response.data.revokedSessions} active sessions revoked.`,

      });


    } catch (error) {

      setFeedback({

        type: "error",

        message:
          error.response?.data?.message ||
          "Unable to log out from all devices.",

      });

    }

  }

  async function handleForgotPassword(event) {
    event.preventDefault();

    setIsSubmitting(true);

    setFeedback({
      type: "",
      message: "",
    });

    try {
      const response = await api.post(
        "/api/auth/forgot-password",
        {
          email: formData.email,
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

  async function handleResetPassword(event) {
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
          password: formData.password,
        },
        {
          skipAuthRefresh: true,
        }
      );

      clearCsrfToken();

      setUser(null);
      setAdminOverview(null);
      setAdminError(null);

      setResetToken("");

      setFormData({
        name: "",
        email: "",
        password: "",
      });

      setMode("login");

      setFeedback({
        type: "success",
        message: response.data.message,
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

      setVerificationToken("");

      setMode("login");

      setFeedback({
        type: "success",
        message: response.data.message,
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

  async function handleResendVerification() {
    if (!formData.email.trim()) {
      setFeedback({
        type: "error",
        message: "Please enter your email address first.",
      });

      return;
    }

    setIsSubmitting(true);

    setFeedback({
      type: "",
      message: "",
    });

    try {
      const response = await api.post(
        "/api/auth/resend-verification",
        {
          email: formData.email,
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
          "Unable to process your request.",
      });

    } finally {
      setIsSubmitting(false);
    }
  }

  // Determine current mode
  const isRegister = mode === "register";



  // STEP 5: Show session-checking screen
  if (isCheckingSession) {

    return (

      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-white">

        <p className="text-slate-400">
          Checking your authentication...
        </p>

      </main>

    );

  }

  if (mode === "forgot-password") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-white">
        <section className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8">

          <p className="text-sm font-bold tracking-[4px] text-indigo-400">
            AUTHLAB
          </p>

          <h1 className="mt-6 text-3xl font-bold">
            Forgot password?
          </h1>

          <p className="mt-2 text-sm text-slate-400">
            Enter your registered email address.
            If an account exists, we'll send a reset link.
          </p>

          <form onSubmit={handleForgotPassword} className="mt-8 space-y-5">

            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="you@example.com"
              required
              maxLength={254}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-indigo-500"
            />

            {feedback.message && (
              <p
                role="status"
                className="text-sm text-emerald-400"
              >
                {feedback.message}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold hover:bg-indigo-500 disabled:opacity-50"
            >
              {isSubmitting ? "Please wait..." : "Send reset link"}
            </button>

          </form>

          <button
            type="button"
            onClick={() => setMode("login")}
            className="mt-6 text-sm text-indigo-400 hover:text-indigo-300"
          >
            Back to login
          </button>

        </section>
      </main>
    );
  }

  if (mode === "reset-password") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-white">
        <section className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8">

          <p className="text-sm font-bold tracking-[4px] text-indigo-400">
            AUTHLAB
          </p>

          <h1 className="mt-6 text-3xl font-bold">
            Choose a new password
          </h1>

          <p className="mt-2 text-sm text-slate-400">
            Your new password must contain at least 12 characters.
          </p>

          <form onSubmit={handleResetPassword} className="mt-8 space-y-5">

            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              placeholder="Enter your new password"
              required
              minLength={12}
              maxLength={128}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-indigo-500"
            />

            {feedback.message && (
              <p role="alert" className="text-sm text-red-400">
                {feedback.message}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting || !resetToken}
              className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold hover:bg-indigo-500 disabled:opacity-50"
            >
              {isSubmitting ? "Please wait..." : "Reset password"}
            </button>

          </form>

        </section>
      </main>
    );
  }

  if (mode === "verify-email") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-white">
        <section className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8">

          <p className="text-sm font-bold tracking-[4px] text-indigo-400">
            AUTHLAB
          </p>

          <h1 className="mt-6 text-3xl font-bold">
            Verify your email
          </h1>

          <p className="mt-3 text-sm text-slate-400">
            Click below to confirm that you have access to the email
            address used during registration.
          </p>

          {feedback.message && (
            <p
              role="alert"
              className="mt-5 text-sm text-red-400"
            >
              {feedback.message}
            </p>
          )}

          <button
            type="button"
            onClick={handleVerifyEmail}
            disabled={isSubmitting || !verificationToken}
            className="mt-8 w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? "Verifying..." : "Verify email"}
          </button>

        </section>
      </main>
    );
  }

  // STEP 6: Show authenticated account view
  if (user) {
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


          <div className="mt-6 rounded-lg border border-emerald-900 bg-emerald-950/40 p-4 text-sm text-emerald-400">

            <p className="font-semibold">
              Authentication successful
            </p>

            <p className="mt-1 text-emerald-500/80">
              Your backend verified your access token and retrieved your account information.

            </p>

          </div>

          {/* Change Password */}
          <div className="mt-6 rounded-xl border border-slate-800 bg-slate-950 p-5">

            <h2 className="text-lg font-bold text-white">
              Change password
            </h2>

            <p className="mt-2 text-sm text-slate-400">
              Confirm your current password before choosing a new one.
              Changing your password will sign out all existing sessions.
            </p>

            <form
              onSubmit={handleChangePassword}
              className="mt-5 space-y-4"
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
                  value={passwordChangeData.currentPassword}
                  onChange={handleSecurityPasswordInput}
                  required
                  maxLength={128}
                  autoComplete="current-password"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-white outline-none focus:border-indigo-500"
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
                  value={passwordChangeData.newPassword}
                  onChange={handleSecurityPasswordInput}
                  required
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-white outline-none focus:border-indigo-500"
                />
              </div>

              {passwordChangeFeedback.message && (
                <p
                  role="alert"
                  className="text-sm text-red-400"
                >
                  {passwordChangeFeedback.message}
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

          </div>

          {/* New Logout Related */}
          <div className="mt-8 grid gap-3">

            <button

              type="button"

              onClick={handleLogout}

              className="w-full rounded-lg border border-red-800 bg-red-950/40 px-4 py-3 font-semibold text-red-400 transition hover:bg-red-950"

            >

              Log out

            </button>


            <button

              type="button"

              onClick={handleLogoutAll}

              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 font-semibold text-slate-200 transition hover:bg-slate-700"

            >

              Log out from all devices

            </button>

          </div>

          {/* Admin Related Code */}
          {user.role === "admin" && (

            <section className="mt-6 rounded-xl border border-purple-800 bg-purple-950/30 p-5">

              <div className="flex items-center gap-2">

                <span className="rounded-lg bg-purple-900 p-2">
                  <span aria-hidden="true">🛡️</span>
                </span>

                <div>

                  <h2 className="font-bold text-purple-300">
                    Admin Overview
                  </h2>

                  <p className="text-xs text-purple-400">
                    Restricted administrative resource
                  </p>

                </div>

              </div>


              {isLoadingAdminOverview && (

                <p className="mt-5 text-sm text-slate-400">
                  Loading admin information...
                </p>

              )}


              {adminError && (

                <p role="alert" className="mt-5 text-sm text-red-400">
                  {adminError}
                </p>

              )}


              {adminOverview && (

                <div className="mt-5">

                  <p className="text-sm text-slate-400">
                    Total registered users
                  </p>

                  <p className="mt-1 text-4xl font-bold text-white">
                    {adminOverview.statistics.totalUsers}
                  </p>

                  <p className="mt-2 text-xs text-purple-400">
                    Retrieved from the protected Express API.
                  </p>

                </div>

              )}

            </section>

          )}


        </section>

      </main>

    );

  }



  // STEP 7: Show registration or login form
  return (

    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-white">

      <section className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-2xl sm:p-10">


        <div className="mb-8 text-center">

          <p className="text-sm font-bold tracking-[4px] text-indigo-400">
            AUTHLAB
          </p>

          <h1 className="mt-5 text-3xl font-bold">

            {isRegister ? "Create account" : "Welcome back"}

          </h1>

          <p className="mt-2 text-sm text-slate-400">

            {isRegister
              ? "Create your account to get started."
              : "Sign in to your AuthLab account."
            }

          </p>

        </div>


        <form onSubmit={handleSubmit} className="space-y-5">


          {isRegister && (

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

                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none transition focus:border-indigo-500"

              />

            </div>

          )}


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

              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none transition focus:border-indigo-500"

            />

          </div>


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

              placeholder={isRegister
                ? "Minimum 12 characters"
                : "Enter your password"
              }

              required

              minLength={isRegister ? 12 : undefined}

              maxLength={128}

              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none transition focus:border-indigo-500"

            />

          </div>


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


          <button

            type="submit"

            disabled={isSubmitting}

            className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"

          >

            {isSubmitting

              ? "Please wait..."

              : isRegister
                ? "Create account"
                : "Log in"

            }

          </button>

          {!isRegister && (
            <div className="text-right">
              <button
                type="button"
                onClick={() => {
                  setFeedback({
                    type: "",
                    message: "",
                  });

                  setMode("forgot-password");
                }}
                className="text-sm font-medium text-indigo-400 hover:text-indigo-300"
              >
                Forgot password?
              </button>
            </div>
          )}


        </form>


        <div className="mt-8 text-center text-sm text-slate-400">

          {isRegister
            ? "Already have an account?"
            : "Don't have an account?"
          }

          <button

            type="button"

            onClick={switchMode}

            className="ml-2 font-semibold text-indigo-400 hover:text-indigo-300"

          >

            {isRegister ? "Log in" : "Register"}

          </button>

          {!isRegister && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={isSubmitting}
                className="text-sm font-medium text-indigo-400 hover:text-indigo-300 disabled:opacity-50"
              >
                Resend verification email
              </button>
            </div>
          )}

        </div>


      </section>

    </main>

  );

}


export default App;