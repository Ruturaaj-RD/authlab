import {
  registerUser,
  EmailAlreadyRegisteredError,
  loginUser,
  InvalidCredentialsError,
  getUserById,
  refreshUserSession,
  logoutUser,
  logoutAllUserSessions,
  EmailNotVerifiedError
} from "../services/auth.service.js";

import {
  ACCESS_TOKEN_TTL_MS,
  REFRESH_TOKEN_TTL_MS,
  InvalidRefreshTokenError,
  RefreshTokenReuseError,
} from "../services/token.service.js";

import {
  requestPasswordResetForEmail,
  completePasswordReset,
  InvalidPasswordResetTokenError,
} from "../services/password-reset.service.js";

import {
  verifyEmailToken,
  resendVerificationForEmail,
  InvalidEmailVerificationTokenError,
  createEmailVerificationForUser,
} from "../services/email-verification.service.js";

import {
  changeUserPassword,
  InvalidCurrentPasswordError,
} from "../services/account-security.service.js";

function getAuthCookieOptions(path, maxAge) {

  return {
    httpOnly: true,

    secure: process.env.NODE_ENV === "production",

    sameSite: "lax",

    path,

    ...(maxAge !== undefined ? { maxAge } : {}),

  };
}

function setAuthCookies(res, tokens) {

  // Remove the legacy refresh cookie with its old path

  res.clearCookie(

    "refresh_token",

    getAuthCookieOptions("/api/auth/refresh")

  );


  // Set access token

  res.cookie(

    "access_token",

    tokens.accessToken,

    getAuthCookieOptions(
      "/api",
      ACCESS_TOKEN_TTL_MS
    )

  );


  // Set refresh token

  res.cookie(

    "refresh_token",

    tokens.refreshToken,

    getAuthCookieOptions(
      "/api/auth",
      REFRESH_TOKEN_TTL_MS
    )

  );


  res.set("Cache-Control", "no-store");

}

export async function register(req, res) {

  try {

    // Call our registration service

    const user = await registerUser(req.body);

    await createEmailVerificationForUser(user);

    // Send successful response

    return res.status(201).json({

      status: "success",

      message: "Account created successfully. Please check your email to verify your account before logging in",

      user,

    });

  } catch (error) {

    // Handle duplicate email

    if (error instanceof EmailAlreadyRegisteredError) {

      return res.status(409).json({

        status: "error",

        message: error.message,

      });

    }


    // Log unexpected backend errors

    console.error("Registration error:", error);


    // Send a safe response to the frontend

    return res.status(500).json({

      status: "error",

      message: "Unable to create account right now.",

    });

  }

}

export async function login(req, res) {

  try {

    // STEP 1: Verify credentials and generate tokens

    const result = await loginUser(req.body);


    // STEP 2: Set access and refresh token cookies

    setAuthCookies(res, result);

    // STEP 4: Return safe user information

    return res.status(200).json({

      status: "success",

      message: "Login successful!",

      user: result.user,

      csrfToken: result.csrfToken

    });


  } catch (error) {


    // Handle invalid credentials

    if (error instanceof InvalidCredentialsError) {

      return res.status(401).json({

        status: "error",

        message: error.message,

      });

    }

    if (error instanceof EmailNotVerifiedError) {
      return res.status(403).json({
        code: "EMAIL_NOT_VERIFIED",
        message:
          "Please verify your email address before logging in.",
      });
    }


    // Log unexpected errors

    console.error("Login error:", error);


    return res.status(500).json({

      status: "error",

      message: "Unable to log in right now.",

    });

  }

}

export async function getCurrentUser(req, res) {

  try {

    // Get user ID from verified access token

    const user = await getUserById(req.user.id);


    // Check whether the account still exists

    if (!user) {

      return res.status(401).json({

        status: "error",

        message: "Account not found. Please log in again.",

      });

    }


    // // Prevent caching of private profile information

    // res.set("Cache-Control", "no-store");


    // // Return the authenticated user's profile

    // return res.status(200).json({

    //   status: "success",

    //   user: user,

    //   csrfToken: req.user.csrfToken

    // });

    res
      .status(200)
      .set("Cache-Control", "no-store")
      .json({
        user,
        csrfToken: req.user.csrfToken
      });


  } catch (error) {

    console.error("Get current user error:", error);

    return res.status(500).json({

      status: "error",

      message: "Unable to retrieve user information.",

    });

  }

}

function clearAuthCookies(res) {

  res.clearCookie(

    "access_token",

    getAuthCookieOptions("/api")

  );


  res.clearCookie(

    "refresh_token",

    getAuthCookieOptions("/api/auth")

  );


  // Also clear the old refresh-cookie path

  res.clearCookie(

    "refresh_token",

    getAuthCookieOptions("/api/auth/refresh")

  );


}

export async function refresh(req, res) {

  // STEP 1: Read the refresh token from the cookie

  const rawRefreshToken = req.cookies?.refresh_token;


  // STEP 2: Reject missing refresh tokens

  if (!rawRefreshToken) {

    clearAuthCookies(res);

    return res.status(401).json({

      status: "error",

      message: "Refresh token missing. Please log in again.",

    });

  }


  try {

    // STEP 3: Rotate the session

    const result = await refreshUserSession(
      rawRefreshToken
    );


    // STEP 4: Set the replacement cookies

    setAuthCookies(res, result);


    // STEP 5: Return safe user information

    return res.status(200).json({

      status: "success",

      message: "Session refreshed successfully.",

      user: result.user,

      csrfToken: result.csrfToken

    });


  } catch (error) {


    // STEP 6: Handle invalid or reused tokens

    if (

      error instanceof InvalidRefreshTokenError ||

      error instanceof RefreshTokenReuseError

    ) {

      if (error instanceof RefreshTokenReuseError) {

        console.warn(
          "SECURITY ALERT: Refresh token reuse detected. Token family revoked."
        );

      }


      clearAuthCookies(res);


      return res.status(401).json({

        status: "error",

        message: "Session expired or invalid. Please log in again.",

      });

    }


    // STEP 7: Handle unexpected failures

    console.error("Refresh session error:", error);


    return res.status(500).json({

      status: "error",

      message: "Unable to refresh session right now.",

    });

  }

}

export async function logout(req, res) {

  try {

    // STEP 1: Read the refresh token from the cookie

    const rawRefreshToken = req.cookies?.refresh_token;


    // STEP 2: Revoke the corresponding session family

    if (rawRefreshToken) {

      await logoutUser(rawRefreshToken);

    }


    // STEP 3: Clear browser authentication cookies

    clearAuthCookies(res);


    // STEP 4: Prevent caching

    res.set("Cache-Control", "no-store");


    // STEP 5: Send success response

    return res.status(200).json({

      status: "success",

      message: "Logged out successfully.",

    });


  } catch (error) {

    console.error("Logout error:", error);


    return res.status(500).json({

      status: "error",

      message: "Unable to securely end your session. Please try again.",

    });

  }

}

export async function logoutAll(req, res) {

  try {

    // STEP 1: Obtain user ID from authenticated request

    const userId = req.user.id;


    // STEP 2: Revoke all active sessions belonging to this user

    const revokedSessions = await logoutAllUserSessions(userId);


    // STEP 3: Clear cookies on the current browser

    clearAuthCookies(res);


    // STEP 4: Prevent caching

    res.set("Cache-Control", "no-store");


    // STEP 5: Return success response

    return res.status(200).json({

      status: "success",

      message: "Logged out from all devices successfully.",

      revokedSessions,

    });


  } catch (error) {

    console.error("Logout all error:", error);


    return res.status(500).json({

      status: "error",

      message: "Unable to end all sessions right now.",

    });

  }

}

export async function requestPasswordReset(req, res) {
  try {
    await requestPasswordResetForEmail(req.body.email);

    return res.status(200).json({
      message:
        "If an account exists for this email, a password reset link will be sent.",
    });

  } catch (error) {
    console.error("Password reset request failed:", error);

    return res.status(500).json({
      message: "Unable to process your request. Please try again.",
    });
  }
}

export async function resetPassword(req, res) {
  try {
    await completePasswordReset(
      req.body.token,
      req.body.password
    );

    // Clear authentication cookies in the current browser.
    clearAuthCookies(res);

    res.set("Cache-Control", "no-store");

    return res.status(200).json({
      message:
        "Password reset successfully. Please log in with your new password.",
    });

  } catch (error) {
    if (error instanceof InvalidPasswordResetTokenError) {
      return res.status(400).json({
        code: "INVALID_OR_EXPIRED_RESET_TOKEN",
        message:
          "This password reset link is invalid or expired. Please request a new one.",
      });
    }

    console.error("Password reset failed:", error);

    return res.status(500).json({
      message: "Unable to reset password. Please try again.",
    });
  }
}

export async function verifyEmail(req, res) {
  try {
    await verifyEmailToken(req.body.token);

    return res.status(200).json({
      message: "Your email address has been verified successfully. You can now log in.",
    });

  } catch (error) {
    if (error instanceof InvalidEmailVerificationTokenError) {
      return res.status(400).json({
        code: "INVALID_OR_EXPIRED_VERIFICATION_TOKEN",
        message:
          "This verification link is invalid, expired or already used.",
      });
    }

    console.error("Email verification failed:", error);

    return res.status(500).json({
      message: "Unable to verify your email address. Please try again.",
    });
  }
}

export async function resendVerification(req, res) {
  try {
    await resendVerificationForEmail(req.body.email);

    return res.status(200).json({
      message:
        "If an account requires verification for this email, a verification link will be sent.",
    });

  } catch (error) {
    console.error("Verification resend failed:", error);

    return res.status(500).json({
      message: "Unable to process your request. Please try again.",
    });
  }
}

export async function changePassword(req, res) {
  try {
    await changeUserPassword(
      req.user.id,
      req.body.currentPassword,
      req.body.newPassword
    );

    // Invalidate authentication cookies on this browser.
    clearAuthCookies(res);

    res.set("Cache-Control", "no-store");

    return res.status(200).json({
      message:
        "Password changed successfully. Please log in again with your new password.",
    });

  } catch (error) {
    if (error instanceof InvalidCurrentPasswordError) {
      return res.status(403).json({
        code: "CURRENT_PASSWORD_INVALID",
        message: "Your current password is incorrect.",
      });
    }

    console.error("Password change failed:", error);

    return res.status(500).json({
      message: "Unable to change your password. Please try again.",
    });
  }
}