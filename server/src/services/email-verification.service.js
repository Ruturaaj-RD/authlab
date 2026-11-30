import {
  randomBytes,
  createHash,
} from "node:crypto";

import { pool } from "../config/db.js";

import {
  sendEmailVerificationEmail,
} from "./email.service.js";

const EMAIL_VERIFICATION_TTL_MS =
  24 * 60 * 60 * 1000;


export class InvalidEmailVerificationTokenError extends Error {
  constructor() {
    super("Invalid or expired verification token.");
    this.name = "InvalidEmailVerificationTokenError";
  }
}

function buildVerificationUrl(rawToken) {
  const configuredUrl = process.env.EMAIL_VERIFICATION_URL;

  if (!configuredUrl) {
    throw new Error(
      "EMAIL_VERIFICATION_URL is not configured."
    );
  }

  const verificationUrl = new URL(configuredUrl);

  verificationUrl.hash = `token=${encodeURIComponent(rawToken)}`;

  return verificationUrl.toString();
}

export async function createEmailVerificationForUser(user) {
  // STEP 1: Generate a random token.
  const rawToken = randomBytes(32).toString("base64url");

  // STEP 2: Hash the token.
  const tokenHash = createHash("sha256")
    .update(rawToken)
    .digest("hex");

  // STEP 3: Calculate expiry. 24 Hours
  const expiresAt = new Date(
    Date.now() + EMAIL_VERIFICATION_TTL_MS
  );

  // STEP 4: Construct the email link.
  const verificationUrl = buildVerificationUrl(rawToken);

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Lock the user record to avoid concurrent token creation.
    const userResult = await client.query(
      `SELECT id, email, email_verified
       FROM users
       WHERE id = $1
       FOR UPDATE`,
      [user.id]
    );

    if (userResult.rowCount === 0) {
      throw new Error("User not found.");
    }

    const currentUser = userResult.rows[0];

    // Already verified? No new token needed.
    if (currentUser.email_verified) {
      await client.query("COMMIT");
      return false;
    }

    // Invalidate previous outstanding verification tokens.
    await client.query(
      `UPDATE email_verification_tokens
       SET used_at = COALESCE(used_at, NOW())
       WHERE user_id = $1
         AND used_at IS NULL`,
      [user.id]
    );

    // Store only the token hash.
    await client.query(
      `INSERT INTO email_verification_tokens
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
        "Email verification rollback failed:",
        rollbackError
      );
    }

    throw error;

  } finally {
    client.release();
  }

  // Send the email after the database transaction commits.
  // Delivery errors should not expose the raw token in API responses.
  // Calls function inside email.service.js
  void sendEmailVerificationEmail({
    to: user.email,
    verificationUrl,
  }).catch((error) => {
    console.error(
      "Email verification delivery failed:",
      error
    );
  });

  return true;
}

export async function verifyEmailToken(rawToken) {
  // STEP 1: Hash the supplied token.
  const tokenHash = createHash("sha256")
    .update(rawToken)
    .digest("hex");

  // STEP 2: Get a database connection.
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // STEP 3: Find and lock a valid unused token.
    const tokenResult = await client.query(
      `SELECT id, user_id
       FROM email_verification_tokens
       WHERE token_hash = $1
         AND used_at IS NULL
         AND expires_at > NOW()
       FOR UPDATE`,
      [tokenHash]
    );

    if (tokenResult.rowCount === 0) {
      throw new InvalidEmailVerificationTokenError();
    }

    const verificationRecord = tokenResult.rows[0];

    // STEP 4: Verify the user's email.
    const userResult = await client.query(
      `UPDATE users
       SET email_verified = TRUE
       WHERE id = $1
       RETURNING id`,
      [verificationRecord.user_id]
    );

    if (userResult.rowCount === 0) {
      throw new InvalidEmailVerificationTokenError();
    }

    // STEP 5: Consume all outstanding tokens for this user.
    await client.query(
      `UPDATE email_verification_tokens
       SET used_at = COALESCE(used_at, NOW())
       WHERE user_id = $1
         AND used_at IS NULL`,
      [verificationRecord.user_id]
    );

    // STEP 6: Commit both changes.
    await client.query("COMMIT");

    return true;

  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error(
        "Email verification rollback failed:",
        rollbackError
      );
    }

    throw error;

  } finally {
    client.release();
  }
}

export async function resendVerificationForEmail(email) {
  const result = await pool.query(
    `SELECT id, email, email_verified
     FROM users
     WHERE email = $1
     LIMIT 1`,
    [email]
  );

  // No account or already verified: do nothing.
  if (
    result.rowCount === 0 ||
    result.rows[0].email_verified
  ) {
    return;
  }

  await createEmailVerificationForUser(result.rows[0]);
}