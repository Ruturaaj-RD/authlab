import argon2 from "argon2";

import {
  randomBytes,
  createHash,
} from "node:crypto";

import { pool } from "../config/db.js";

import {
  sendPasswordResetEmail,
  sendPasswordChangedEmail,
} from "./email.service.js";

const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;


export class InvalidPasswordResetTokenError extends Error {
  constructor() {
    super("Invalid or expired password reset token.");
    this.name = "InvalidPasswordResetTokenError";
  }
}


// Build the trusted password-reset URL.
function buildPasswordResetUrl(rawToken) {
  const configuredUrl = process.env.PASSWORD_RESET_URL;

  if (!configuredUrl) {
    throw new Error("PASSWORD_RESET_URL is not configured.");
  }

  const resetUrl = new URL(configuredUrl);

  resetUrl.hash =
    `reset-password?token=${encodeURIComponent(rawToken)}`;

  return resetUrl.toString();
}


// --------------------------------------------------
// FUNCTION 1: Request password reset
// --------------------------------------------------

export async function requestPasswordResetForEmail(email) {

  // STEP 1: Find the account.
  const userResult = await pool.query(
    `SELECT id, email
     FROM users
     WHERE email = $1
     LIMIT 1`,
    [email]
  );

  if (userResult.rowCount === 0) {
    return;
  }

  const user = userResult.rows[0];

  // STEP 2: Generate a random token.
  const rawToken = randomBytes(32).toString("base64url");

  // STEP 3: Hash the token.
  const tokenHash = createHash("sha256")
    .update(rawToken)
    .digest("hex");

  // STEP 4: Calculate expiry.
  const expiresAt = new Date(
    Date.now() + RESET_TOKEN_TTL_MS
  );

  // STEP 5: Build the reset link.
  const resetUrl = buildPasswordResetUrl(rawToken);

  // STEP 6: Start transaction.
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Lock the user record.
    const lockedUser = await client.query(
      `SELECT id
       FROM users
       WHERE id = $1
       FOR UPDATE`,
      [user.id]
    );

    if (lockedUser.rowCount === 0) {
      throw new Error("User not found.");
    }

    // Invalidate previous unused reset tokens.
    await client.query(
      `UPDATE password_reset_tokens
       SET used_at = COALESCE(used_at, NOW())
       WHERE user_id = $1
         AND used_at IS NULL`,
      [user.id]
    );

    // Store only the hash.
    await client.query(
      `INSERT INTO password_reset_tokens
        (user_id, token_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [
        user.id,
        tokenHash,
        expiresAt,
      ]
    );

    await client.query("COMMIT");

  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error(
        "Password reset rollback failed:",
        rollbackError
      );
    }

    throw error;

  } finally {
    client.release();
  }

  // STEP 7: Send the reset email.
  void sendPasswordResetEmail({
    to: user.email,
    resetUrl,
  }).catch((error) => {
    console.error(
      "Password reset email delivery failed:",
      error
    );
  });
}


// --------------------------------------------------
// FUNCTION 2: Complete password reset
// --------------------------------------------------

export async function completePasswordReset(rawToken, newPassword) {

  // STEP 1: Hash the submitted token.
  const tokenHash = createHash("sha256")
    .update(rawToken)
    .digest("hex");

  // STEP 2: Check whether a valid token exists.
  const precheck = await pool.query(
    `SELECT id, user_id
     FROM password_reset_tokens
     WHERE token_hash = $1
       AND used_at IS NULL
       AND expires_at > NOW()
     LIMIT 1`,
    [tokenHash]
  );

  if (precheck.rowCount === 0) {
    throw new InvalidPasswordResetTokenError();
  }

  // STEP 3: Hash the new password before opening transaction.
  const passwordHash = await argon2.hash(newPassword, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  // STEP 4: Get database connection.
  const client = await pool.connect();

  let notificationEmail = null;

  try {
    await client.query("BEGIN");

    // STEP 5: Lock the user first.
    // This keeps lock ordering consistent with change-password.
    const lockedUser = await client.query(
      `SELECT id
       FROM users
       WHERE id = $1
       FOR UPDATE`,
      [precheck.rows[0].user_id]
    );

    if (lockedUser.rowCount === 0) {
      throw new InvalidPasswordResetTokenError();
    }

    // STEP 6: Lock and revalidate the reset token.
    const tokenResult = await client.query(
      `SELECT id, user_id
       FROM password_reset_tokens
       WHERE id = $1
         AND user_id = $2
         AND used_at IS NULL
         AND expires_at > NOW()
       FOR UPDATE`,
      [
        precheck.rows[0].id,
        precheck.rows[0].user_id,
      ]
    );

    if (tokenResult.rowCount === 0) {
      throw new InvalidPasswordResetTokenError();
    }

    const resetRecord = tokenResult.rows[0];

    const userId = resetRecord.user_id;

    // STEP 7: Update password and invalidate old JWTs.
    const userResult = await client.query(
      `UPDATE users
       SET password_hash = $1,
           token_version = token_version + 1,
           password_changed_at = NOW()
       WHERE id = $2
       RETURNING email`,
      [passwordHash, userId]
    );

    if (userResult.rowCount === 0) {
      throw new InvalidPasswordResetTokenError();
    }

    // Save email for the notification after commit.
    notificationEmail = userResult.rows[0].email;

    // STEP 8: Invalidate all outstanding reset tokens.
    await client.query(
      `UPDATE password_reset_tokens
       SET used_at = COALESCE(used_at, NOW())
       WHERE user_id = $1
         AND used_at IS NULL`,
      [userId]
    );

    // STEP 9: Revoke all active refresh-token sessions.
    await client.query(
      `UPDATE refresh_tokens
       SET revoked_at = COALESCE(revoked_at, NOW())
       WHERE user_id = $1
         AND revoked_at IS NULL`,
      [userId]
    );

    // STEP 10: Commit everything together.
    await client.query("COMMIT");

  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error(
        "Password reset rollback failed:",
        rollbackError
      );
    }

    throw error;

  } finally {
    client.release();
  }

  // STEP 11: Notify the user after successful password change.
  void sendPasswordChangedEmail({
    to: notificationEmail,
  }).catch((error) => {
    console.error(
      "Password reset notification failed:",
      error
    );
  });
}