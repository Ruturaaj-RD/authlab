import { rateLimit } from "express-rate-limit";

// Common response when a rate limit is exceeded.
function loginRateLimitHandler(req, res) {
  return res.status(429).json({
    status: "error",
    code: "TOO_MANY_LOGIN_ATTEMPTS",
    message: "Too many login attempts. Please try again later.",
  });
}

// LIMITER 1: Limit requests from an individual IP.
export const loginIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,

  limit: 30,

  standardHeaders: "draft-8",

  legacyHeaders: false,

  handler: loginRateLimitHandler,
});

// LIMITER 2: Limit failed attempts against an individual email.
export const loginAccountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,

  limit: 5,

  keyGenerator: (req) => `login-email:${req.body.email}`,

  skipSuccessfulRequests: true,

  standardHeaders: "draft-8",

  legacyHeaders: false,

  handler: loginRateLimitHandler,
});

export const forgotPasswordIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

export const forgotPasswordAccountLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,

  // Runs after validation, so email is normalized.
  keyGenerator: (req) => `forgot-password:${req.body.email}`,

  standardHeaders: "draft-8",
  legacyHeaders: false,

  // Preserve the generic response even when the account limit is reached.
  handler: (req, res) => {
    return res.status(200).json({
      message:
        "If an account exists for this email, a password reset link will be sent.",
    });
  },
});

export const resetPasswordIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

export const resendVerificationIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

export const resendVerificationAccountLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,

  keyGenerator: (req) =>
    `resend-verification:${req.body.email}`,

  standardHeaders: "draft-8",
  legacyHeaders: false,

  handler: (req, res) => {
    return res.status(200).json({
      message:
        "If an account requires verification for this email, a verification link will be sent.",
    });
  },
});

export const changePasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});