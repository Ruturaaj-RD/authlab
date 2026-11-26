import jwt from "jsonwebtoken";

import {
  randomBytes,
  randomUUID,
  createHash,
} from "node:crypto";

import { pool } from "../config/db.js";


// Token lifetimes
// Access token 10 minutes
export const ACCESS_TOKEN_TTL_MS = 60 * 1000 * 10;

// Refresh token 7 days
export const REFRESH_TOKEN_TTL_MS =
  7 * 24 * 60 * 60 * 1000;

// Errors while rotating a refresh token
export class InvalidRefreshTokenError extends Error {
  constructor() {
    super("Invalid or expired refresh token.");
    this.name = "InvalidRefreshTokenError";
  }
}

export class RefreshTokenReuseError extends Error {
  constructor() {
    super("Refresh token reuse detected.");
    this.name = "RefreshTokenReuseError";
  }
}

// Generate access JWT + CSRF Token with Secret
export function createAccessToken(user) {

  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is not configured.");
  }

  if (!Number.isInteger(user.token_version)) {
    throw new Error("User token_version is missing or invalid.");
  }

  // Creating a CSRF Token
  const csrfToken = randomBytes(32).toString("base64url");

  const accessToken = jwt.sign(
    {
      role: user.role,
      csrf: csrfToken,
      tokenVersion: user.token_version,
    },
    secret,
    {
      algorithm: "HS256",
      subject: user.id,
      issuer: "authlab-api",
      audience: "authlab-client",
      expiresIn: "10m",
      jwtid: randomUUID()
    }
  );

  return {
    accessToken,
    csrfToken
  };

}

// Create refresh token and its database session
export async function createRefreshSession(userId) {

  // STEP 1: Generate a cryptographically random token

  const refreshToken = randomBytes(32).toString("base64url");


  // STEP 2: Generate its SHA-256 hash

  const tokenHash = createHash("sha256")
    .update(refreshToken)
    .digest("hex");


  // STEP 3: Generate a new token family ID

  const tokenFamilyId = randomUUID();


  // STEP 4: Calculate expiration date

  const expiresAt = new Date(
    Date.now() + REFRESH_TOKEN_TTL_MS
  );


  // STEP 5: Store the hash and session information

  await pool.query(

    `INSERT INTO refresh_tokens
      (user_id, token_hash, token_family_id, expires_at)
     VALUES ($1, $2, $3, $4)`,

    [
      userId,
      tokenHash,
      tokenFamilyId,
      expiresAt,
    ]

  );

  // Return the raw token to the calling service.
  // It will be sent to the browser as an HTTP-only cookie.

  return refreshToken;

}

export async function rotateRefreshSession(rawRefreshToken) {

  // STEP 1: Hash the incoming refresh token

  const oldTokenHash = createHash("sha256")
    .update(rawRefreshToken)
    .digest("hex");


  // STEP 2: Generate a replacement refresh token

  const newRefreshToken = randomBytes(32).toString("base64url");

  const newTokenHash = createHash("sha256")
    .update(newRefreshToken)
    .digest("hex");


  // STEP 3: Get a dedicated database connection

  const client = await pool.connect();

  let outcome;


  try {

    // STEP 4: Start transaction

    await client.query("BEGIN");


    // STEP 5: Find and LOCK the existing token record

    const tokenResult = await client.query(

      `SELECT
        id,
        user_id,
        token_family_id,
        expires_at,
        revoked_at,
        (expires_at > NOW()) AS is_unexpired
       FROM refresh_tokens
       WHERE token_hash = $1
       FOR UPDATE`,

      [oldTokenHash]

    );


    // STEP 6: Reject unknown tokens

    if (tokenResult.rowCount === 0) {

      throw new InvalidRefreshTokenError();

    }


    const existingToken = tokenResult.rows[0];


    // STEP 7: Detect reuse of an already-revoked token

    if (existingToken.revoked_at !== null) {

      // Revoke all remaining active tokens in this family

      await client.query(

        `UPDATE refresh_tokens
         SET revoked_at = COALESCE(revoked_at, NOW())
         WHERE token_family_id = $1
           AND revoked_at IS NULL`,

        [existingToken.token_family_id]

      );


      await client.query("COMMIT");


      outcome = {
        reuseDetected: true,
      };

    }


    // STEP 8: Reject expired tokens

    else if (!existingToken.is_unexpired) {

      throw new InvalidRefreshTokenError();

    }


    else {

      // STEP 9: Retrieve current user information

      const userResult = await client.query(

        `SELECT id, name, email, role, token_version
         FROM users
         WHERE id = $1
         LIMIT 1`,

        [existingToken.user_id]

      );


      const user = userResult.rows[0];


      if (!user) {

        throw new InvalidRefreshTokenError();

      }


      // STEP 10: Generate the new access token

      const { accessToken, csrfToken } = createAccessToken(user);


      // STEP 11: Revoke the previous refresh token

      await client.query(

        `UPDATE refresh_tokens
         SET revoked_at = NOW()
         WHERE id = $1
           AND revoked_at IS NULL`,

        [existingToken.id]

      );


      // STEP 12: Insert the replacement refresh token

      await client.query(

        `INSERT INTO refresh_tokens
          (user_id, token_hash, token_family_id, expires_at)
         VALUES ($1, $2, $3, $4)`,

        [
          existingToken.user_id,
          newTokenHash,
          existingToken.token_family_id,
          new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
        ]

      );


      // STEP 13: Commit both database changes

      await client.query("COMMIT");


      outcome = {

        user,

        accessToken: accessToken,

        refreshToken: newRefreshToken,

        csrfToken: csrfToken

      };

    }


  } catch (error) {

    // Roll back incomplete database operations

    try {

      await client.query("ROLLBACK");

    } catch (rollbackError) {

      console.error("Database rollback failed:", rollbackError);

    }

    throw error;


  }

  finally {

    // Always release the connection

    client.release();

  }


  // Throw reuse error AFTER the family revocation commits

  if (outcome.reuseDetected) {

    throw new RefreshTokenReuseError();

  }


  return outcome;

}

export async function revokeRefreshSession(rawRefreshToken) {

  // STEP 1: Hash the incoming refresh token

  const tokenHash = createHash("sha256")
    .update(rawRefreshToken)
    .digest("hex");


  // STEP 2: Get a dedicated database connection

  const client = await pool.connect();


  try {

    // STEP 3: Start transaction

    await client.query("BEGIN");


    // STEP 4: Find and lock the token record

    const result = await client.query(

      `SELECT token_family_id
       FROM refresh_tokens
       WHERE token_hash = $1
       FOR UPDATE`,

      [tokenHash]

    );


    // STEP 5: If the token doesn't exist, finish safely

    if (result.rowCount === 0) {

      await client.query("COMMIT");

      return false;

    }


    // STEP 6: Retrieve the token family

    const tokenFamilyId = result.rows[0].token_family_id;


    // STEP 7: Revoke every token in this family

    await client.query(

      `UPDATE refresh_tokens
       SET revoked_at = COALESCE(revoked_at, NOW())
       WHERE token_family_id = $1`,

      [tokenFamilyId]

    );


    // STEP 8: Commit the transaction

    await client.query("COMMIT");


    return true;


  } catch (error) {

    // Undo incomplete database operations

    try {

      await client.query("ROLLBACK");

    } catch (rollbackError) {

      console.error("Logout rollback failed:", rollbackError);

    }


    throw error;


  } finally {

    // Always release the connection

    client.release();

  }

}

export async function revokeAllUserSessions(userId) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // STEP 1: Increment the account's token version.
    const userResult = await client.query(
      `UPDATE users
       SET token_version = token_version + 1
       WHERE id = $1
       RETURNING id`,
      [userId]
    );

    if (userResult.rowCount === 0) {
      throw new Error("User not found.");
    }

    // STEP 2: Revoke all active refresh-token records.
    const result = await client.query(
      `UPDATE refresh_tokens
       SET revoked_at = COALESCE(revoked_at, NOW())
       WHERE user_id = $1
         AND revoked_at IS NULL
       RETURNING id`,
      [userId]
    );

    // STEP 3: Commit both changes.
    await client.query("COMMIT");

    return result.rowCount;

  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error(
        "Logout-all rollback failed:",
        rollbackError
      );
    }

    throw error;

  } finally {
    client.release();
  }
}