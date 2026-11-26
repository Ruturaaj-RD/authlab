import jwt from "jsonwebtoken";

import { pool } from "../config/db.js";

export async function authenticate(req, res, next) {
  const token = req.cookies?.access_token;

  if (!token) {
    return res.status(401).json({
      message: "Authentication required.",
    });
  }

  const secret = process.env.JWT_SECRET;

  if (!secret) {
    return next(new Error("JWT_SECRET is not configured."));
  }

  let payload;

  // STEP 1: Verify JWT signature and standard claims.
  try {
    payload = jwt.verify(token, secret, {
      algorithms: ["HS256"],
      issuer: "authlab-api",
      audience: "authlab-client",
    });

  } catch {
    return res.status(401).json({
      message: "Invalid or expired access token. Please log in again.",
    });
  }

  // STEP 2: Validate our required custom claims.
  if (
    !payload ||
    typeof payload !== "object" ||
    typeof payload.sub !== "string" ||
    typeof payload.csrf !== "string" ||
    !Number.isSafeInteger(payload.tokenVersion) ||
    payload.tokenVersion < 0
  ) {
    return res.status(401).json({
      message: "Invalid authentication token.",
    });
  }

  // STEP 3: Retrieve the current version from PostgreSQL.
  let userResult;

  try {
    userResult = await pool.query(
      `SELECT token_version
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [payload.sub]
    );

  } catch (error) {
    // A database failure is a server problem, not an invalid JWT.
    return next(error);
  }

  if (userResult.rowCount === 0) {
    return res.status(401).json({
      message: "Account no longer exists.",
    });
  }

  const currentTokenVersion = userResult.rows[0].token_version;

  // STEP 4: Compare the JWT version with the database version.
  if (payload.tokenVersion !== currentTokenVersion) {
    return res.status(401).json({
      code: "TOKEN_REVOKED",
      message: "Your session is no longer valid. Please log in again.",
    });
  }

  // STEP 5: Attach authenticated user information.
  req.user = {
    id: payload.sub,
    csrfToken: payload.csrf,
    tokenVersion: payload.tokenVersion,
  };

  next();
}