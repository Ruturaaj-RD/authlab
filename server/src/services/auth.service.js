import argon2 from "argon2";

import { pool } from "../config/db.js";

import {
  createAccessToken,
  createRefreshSession,
  rotateRefreshSession,
  revokeRefreshSession,
  revokeAllUserSessions,
} from "./token.service.js";

export class EmailAlreadyRegisteredError extends Error {

  constructor() {

    super("An account with this email already exists.");

    this.name = "EmailAlreadyRegisteredError";

    this.code = "EMAIL_ALREADY_EXISTS";

  }

}

export class InvalidCredentialsError extends Error {

  constructor() {

    super("Invalid email or password.");

    this.name = "InvalidCredentialsError";

  }

}

export class EmailNotVerifiedError extends Error {
  constructor() {
    super("Please verify your email address before logging in.");
    this.name = "EmailNotVerifiedError";
  }
}

export async function registerUser({ name, email, password }) {

  // STEP 1: Check whether this email is already registered

  const existingUser = await pool.query(

    `SELECT id
     FROM users
     WHERE LOWER(email) = $1
     LIMIT 1`,

    [email]

  );

  if (existingUser.rowCount > 0) {

    throw new EmailAlreadyRegisteredError();

  }


  // STEP 2: Hash the user's password

  const passwordHash = await argon2.hash(password, {

    type: argon2.argon2id,

    memoryCost: 19456,

    timeCost: 2,

    parallelism: 1,

  });


  // STEP 3: Insert the new user into PostgreSQL

  try {

    const result = await pool.query(

      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, role, created_at`,

      [name, email, passwordHash]

    );

    return result.rows[0];

  } catch (error) {

    // Handle simultaneous duplicate registration attempts

    if (
      error.code === "23505" &&
      error.constraint === "users_email_lower_unique_idx"
    ) {

      throw new EmailAlreadyRegisteredError();

    }

    throw error;

  }

}

export async function loginUser({ email, password }) {

  // STEP 1: Find the user by email

  const result = await pool.query(

    `SELECT
      id,
      name,
      email,
      password_hash,
      role,
      email_verified,
      token_version
     FROM users
     WHERE email = $1
     LIMIT 1`,

    [email]

  );


  const user = result.rows[0];


  // STEP 2: Check whether the user exists

  if (!user) {

    throw new InvalidCredentialsError();

  }

  // STEP 3: Verify the entered password against the stored hash

  const isPasswordValid = await argon2.verify(
    user.password_hash,
    password
  );


  if (!isPasswordValid) {

    throw new InvalidCredentialsError();

  }

  if (!user.email_verified) {
    throw new EmailNotVerifiedError();
  }

  // STEP 4: Generate access token

  const { accessToken, csrfToken } = createAccessToken(user);

  // STEP 5: Create refresh-token session

  const refreshToken = await createRefreshSession(user.id);


  // STEP 6: Return safe user information and tokens

  return {

    user: {

      id: user.id,

      name: user.name,

      email: user.email,

      role: user.role,

    },

    accessToken,

    refreshToken,

    csrfToken

  };

}

export async function getUserById(userId) {

  const result = await pool.query(

    `SELECT
      id,
      name,
      email,
      role,
      created_at
     FROM users
     WHERE id = $1
     LIMIT 1`,

    [userId]

  );


  return result.rows[0] ?? null;

}

export async function refreshUserSession(rawRefreshToken) {

  return rotateRefreshSession(rawRefreshToken);

  // This keeps our HTTP controller independent of the database transaction implementation.
  // The controller will ask the authentication service to refresh the session, 
  // and the service will delegate token rotation to the token service.
}

export async function logoutUser(rawRefreshToken) {

  return revokeRefreshSession(rawRefreshToken);

}

export async function logoutAllUserSessions(userId) {

  return revokeAllUserSessions(userId);

}
