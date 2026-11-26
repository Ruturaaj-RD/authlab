import { Router } from "express";

import {
  register,
  login,
  getCurrentUser,
  refresh,
  logout,
  logoutAll,
  requestPasswordReset,
  resetPassword,
  verifyEmail,
  resendVerification,
  changePassword,
} from "../controllers/auth.controller.js";

import { authenticate } from "../middleware/authenticate.js";

import { validateBody } from "../middleware/validate.js";

import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  resendVerificationSchema,
  changePasswordSchema,
} from "../schemas/auth.schema.js";

import { requireCsrfToken } from "../middleware/requireCsrfToken.js";

import {
  loginIpLimiter,
  loginAccountLimiter,
  forgotPasswordIpLimiter,
  forgotPasswordAccountLimiter,
  resetPasswordIpLimiter,
  resendVerificationIpLimiter,
  resendVerificationAccountLimiter,
  changePasswordLimiter,
} from "../middleware/rateLimiters.js";

const router = Router();

router.post(
  "/register",
  validateBody(registerSchema),
  register
);

router.post(
  "/login",
  loginIpLimiter,
  validateBody(loginSchema),
  loginAccountLimiter,
  login
);

router.post(
  "/refresh",
  refresh
);

router.post(
  "/logout",
  logout
);


router.post(
  "/logout-all",
  authenticate,
  requireCsrfToken,
  logoutAll
);

router.post(
  "/forgot-password",
  forgotPasswordIpLimiter,
  validateBody(forgotPasswordSchema),
  forgotPasswordAccountLimiter,
  requestPasswordReset
);

router.post(
  "/reset-password",
  resetPasswordIpLimiter,
  validateBody(resetPasswordSchema),
  resetPassword
);

router.post(
  "/verify-email",
  validateBody(verifyEmailSchema),
  verifyEmail
);

router.post(
  "/resend-verification",
  resendVerificationIpLimiter,
  validateBody(resendVerificationSchema),
  resendVerificationAccountLimiter,
  resendVerification
);

router.patch(
  "/change-password",
  authenticate,
  requireCsrfToken,
  changePasswordLimiter,
  validateBody(changePasswordSchema),
  changePassword
);

router.get(
  "/me",
  authenticate,
  getCurrentUser
);

export default router;

// POST /api/auth/login, /register, /refresh and /logout are not covered by
// JWT-based middleware in our current design. They are still covered by the global
// Origin check. In particular, /refresh and /logout must continue working when
// the access JWT has expired.