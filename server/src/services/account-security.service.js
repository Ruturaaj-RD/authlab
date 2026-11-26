import argon2 from "argon2";

import { pool } from "../config/db.js";

import {
  sendPasswordChangedEmail,
} from "./email.service.js";


export class InvalidCurrentPasswordError extends Error {
  constructor() {
    super("Your current password is incorrect.");
    this.name = "InvalidCurrentPasswordError";
  }
}


export async function changeUserPassword(
  userId,
  currentPassword,
  newPassword
) {
  // STEP 1: Retrieve the current password hash and email.
  const userResult = await pool.query(
    `SELECT id, email, password_hash
     FROM users
     WHERE id = $1
     LIMIT 1`,
    [userId]
  );

  if (userResult.rowCount === 0) {
    throw new InvalidCurrentPasswordError();
  }

  const user = userResult.rows[0];

  // STEP 2: Verify the current password.
  const isCurrentPasswordValid = await argon2.verify(
    user.password_hash,
    currentPassword
  );

  if (!isCurrentPasswordValid) {
    throw new InvalidCurrentPasswordError();
  }

  // STEP 3: Hash the new password.
  const newPasswordHash = await argon2.hash(
    newPassword,
    {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    }
  );

  // STEP 4: Start a transaction.
  const client = await pool.connect();

  let revokedSessionCount = 0;

  try {
    await client.query("BEGIN");

    // STEP 5: Lock the user's record.
    const lockedUserResult = await client.query(
      `SELECT password_hash
       FROM users
       WHERE id = $1
       FOR UPDATE`,
      [userId]
    );

    if (
      lockedUserResult.rowCount === 0 ||
      lockedUserResult.rows[0].password_hash !== user.password_hash
    ) {
      // Another password change or reset happened
      // after our initial verification.
      throw new InvalidCurrentPasswordError();
    }

    // STEP 6: Update password and increment token version.
    await client.query(
      `UPDATE users
       SET password_hash = $1,
           token_version = token_version + 1,
           password_changed_at = NOW()
       WHERE id = $2`,
      [newPasswordHash, userId]
    );

    // STEP 7: Revoke all active refresh-token records.
    const revokedResult = await client.query(
      `UPDATE refresh_tokens
       SET revoked_at = COALESCE(revoked_at, NOW())
       WHERE user_id = $1
         AND revoked_at IS NULL
       RETURNING id`,
      [userId]
    );

    revokedSessionCount = revokedResult.rowCount;

    // STEP 8: Invalidate unused password-reset tokens.
    await client.query(
      `UPDATE password_reset_tokens
       SET used_at = COALESCE(used_at, NOW())
       WHERE user_id = $1
         AND used_at IS NULL`,
      [userId]
    );

    // STEP 9: Commit everything.
    await client.query("COMMIT");

  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error(
        "Password change rollback failed:",
        rollbackError
      );
    }

    throw error;

  } finally {
    client.release();
  }

  // STEP 10: Send a security notification after commit.
  void sendPasswordChangedEmail({
    to: user.email,
  }).catch((error) => {
    console.error("Password change notification failed:", error);
  });

  return {
    revokedSessionCount,
  };
}