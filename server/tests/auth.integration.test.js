import {
    describe,
    it,
    before,
    after,
} from "node:test";

import assert from "node:assert/strict";

import {
    randomUUID,
    randomBytes,
    createHash,
} from "node:crypto";

import request from "supertest";

import app from "../src/app.js";

import { pool } from "../src/config/db.js";


// --------------------------------------------------
// TEST CONFIGURATION
// --------------------------------------------------

const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN;

const TEST_EMAIL = `authlab-${randomUUID()}@example.test`;

const TEST_PASSWORD = "AuthLab-Test-Password-123!";

// Agent remembers cookies between requests.
const agent = request.agent(app);

let userId = null;

let csrfToken = null;

let currentAccessCookie = null;

let currentRefreshCookie = null;

let initialTokenFamilyId = null;

let verificationTokenForTest = null;

const CHANGED_PASSWORD = "AuthLab-Changed-Password-456!";

const RESET_PASSWORD = "AuthLab-Reset-Password-789!";

const RATE_LIMIT_EMAIL = `rate-limit-${randomUUID()}@example.test`;

let passwordChangeAccessCookie = null;

let passwordChangeRefreshCookie = null;

let resetTokenForTest = null;

let postChangeAccessCookie = null;


// --------------------------------------------------
// HELPER: Extract a cookie from Set-Cookie headers
// --------------------------------------------------

function extractCookie(setCookieHeaders, cookieName, path) {

    const cookieHeader = setCookieHeaders.find((header) => {

        const attributes = header
            .split(";")
            .map((value) => value.trim());

        return (
            header.startsWith(`${cookieName}=`) &&
            attributes.includes(`Path=${path}`) &&
            !attributes.some((attribute) =>
                /^Max-Age=0$/i.test(attribute)
            )
        );

    });

    assert.ok(
        cookieHeader,
        `${cookieName} cookie with Path=${path} was not found`
    );

    return cookieHeader.split(";")[0];
}


// --------------------------------------------------
// TEST LIFECYCLE
// --------------------------------------------------

describe("AuthLab authentication API", () => {

    before(async () => {

        // CRITICAL DATABASE SAFETY CHECK.
        if (
            process.env.NODE_ENV !== "test" ||
            process.env.DB_NAME !== "authlab_test_db"
        ) {
            throw new Error(
                "Tests refused to run. Check NODE_ENV and DB_NAME."
            );
        }

        assert.ok(
            CLIENT_ORIGIN,
            "CLIENT_ORIGIN is missing from .env.test"
        );

        await pool.query("SELECT 1");

    });


    after(async () => {
        try {
            // Never perform cleanup against a non-test database.
            if (
                process.env.NODE_ENV === "test" &&
                process.env.DB_NAME === "authlab_test_db"
            ) {
                await pool.query(
                    `DELETE FROM users
         WHERE email = $1`,
                    [TEST_EMAIL]
                );
            }

        } finally {
            await pool.end();
        }
    });

    // ------------------------------------------------
    // TEST 1: Unauthenticated access
    // ------------------------------------------------

    it("should reject /me when no access cookie exists", async () => {

        const response = await request(app)
            .get("/api/auth/me");

        assert.equal(response.status, 401);

    });


    // ------------------------------------------------
    // TEST 2: Registration
    // ------------------------------------------------

    it("should register a new unverified user", async () => {

        const response = await agent
            .post("/api/auth/register")
            .set("Origin", CLIENT_ORIGIN)
            .send({
                name: "AuthLab Test User",
                email: TEST_EMAIL,
                password: TEST_PASSWORD,
            });

        assert.equal(response.status, 201);

        // Check the database directly.
        const result = await pool.query(
            `SELECT
         id,
         email,
         password_hash,
         email_verified,
         token_version
       FROM users
       WHERE email = $1`,
            [TEST_EMAIL]
        );

        assert.equal(result.rowCount, 1);

        const user = result.rows[0];

        userId = user.id;

        // Remove the real registration-generated token.
        // We will create a known token for this automated test.
        await pool.query(
            `DELETE FROM email_verification_tokens
     WHERE user_id = $1`,
            [userId]
        );

        // Create a known token for testing the verification endpoint.
        // Store only its hash in the test database.
        verificationTokenForTest = randomBytes(32).toString("base64url");

        const verificationTokenHash = createHash("sha256")
            .update(verificationTokenForTest)
            .digest("hex");

        await pool.query(
            `INSERT INTO email_verification_tokens
    (user_id, token_hash, expires_at)
   VALUES ($1, $2, NOW() + INTERVAL '24 hours')`,
            [
                userId,
                verificationTokenHash,
            ]
        );

        // Password must never be stored as plaintext.
        assert.notEqual(user.password_hash, TEST_PASSWORD);

        // New account requires email verification.
        assert.equal(user.email_verified, false);

        // Initial JWT generation number.
        assert.equal(user.token_version, 0);

        // Registration must not automatically log in the user.
        assert.equal(response.body.accessToken, undefined);
        assert.equal(response.body.refreshToken, undefined);

        // A verification token should have been created.
        const verificationResult = await pool.query(
            `SELECT id
       FROM email_verification_tokens
       WHERE user_id = $1
         AND used_at IS NULL`,
            [userId]
        );

        assert.equal(verificationResult.rowCount, 1);

    });


    // ------------------------------------------------
    // TEST 3: Block unverified login
    // ------------------------------------------------

    it("should reject login before email verification", async () => {

        const response = await agent
            .post("/api/auth/login")
            .set("Origin", CLIENT_ORIGIN)
            .send({
                email: TEST_EMAIL,
                password: TEST_PASSWORD,
            });

        assert.equal(response.status, 403);

        assert.equal(
            response.body.code,
            "EMAIL_NOT_VERIFIED"
        );

    });

    // ------------------------------------------------
    // TEST 4: Verify email
    // ------------------------------------------------

    it("should verify email with a valid verification token", async () => {

        const response = await agent
            .post("/api/auth/verify-email")
            .set("Origin", CLIENT_ORIGIN)
            .send({
                token: verificationTokenForTest,
            });

        assert.equal(response.status, 200);

        const userResult = await pool.query(
            `SELECT email_verified
     FROM users
     WHERE id = $1`,
            [userId]
        );

        assert.equal(userResult.rows[0].email_verified, true);

        const tokenResult = await pool.query(
            `SELECT used_at
     FROM email_verification_tokens
     WHERE token_hash = $1`,
            [
                createHash("sha256")
                    .update(verificationTokenForTest)
                    .digest("hex"),
            ]
        );

        assert.ok(tokenResult.rows[0].used_at !== null);

    });


    // ------------------------------------------------
    // TEST 5: Prevent verification-token reuse
    // ------------------------------------------------

    it("should reject an already-used verification token", async () => {

        const response = await agent
            .post("/api/auth/verify-email")
            .set("Origin", CLIENT_ORIGIN)
            .send({
                token: verificationTokenForTest,
            });

        assert.equal(response.status, 400);

        assert.equal(
            response.body.code,
            "INVALID_OR_EXPIRED_VERIFICATION_TOKEN"
        );

    });


    // ------------------------------------------------
    // TEST 6: Successful login
    // ------------------------------------------------

    it("should log in a verified user and issue cookies", async () => {

        const response = await agent
            .post("/api/auth/login")
            .set("Origin", CLIENT_ORIGIN)
            .send({
                email: TEST_EMAIL,
                password: TEST_PASSWORD,
            });

        assert.equal(response.status, 200);

        assert.equal(response.body.user.email, TEST_EMAIL);

        // CSRF token must be present in JSON.
        assert.equal(typeof response.body.csrfToken, "string");

        assert.ok(response.body.csrfToken.length > 0);

        csrfToken = response.body.csrfToken;

        // Password hash must not be exposed.
        assert.equal(
            response.body.user.password_hash,
            undefined
        );

        // Access and refresh tokens must not be exposed in JSON.
        assert.equal(response.body.accessToken, undefined);
        assert.equal(response.body.refreshToken, undefined);

        // Verify HttpOnly cookies were issued.
        const setCookies = response.headers["set-cookie"] ?? [];

        const accessCookieHeader = setCookies.find(
            (header) => header.startsWith("access_token=")
        );

        const refreshCookieHeader = setCookies.find(
            (header) => header.startsWith("refresh_token=") &&
                header.split(";").some(
                    (part) => part.trim() === "Path=/api/auth"
                )
        );

        assert.ok(accessCookieHeader);
        assert.ok(refreshCookieHeader);

        assert.match(accessCookieHeader, /HttpOnly/i);
        assert.match(refreshCookieHeader, /HttpOnly/i);

    });


    // ------------------------------------------------
    // TEST 7: Session restoration
    // ------------------------------------------------

    it("should restore the current user through /me", async () => {

        const response = await agent
            .get("/api/auth/me");

        assert.equal(response.status, 200);

        assert.equal(response.body.user.email, TEST_EMAIL);

        assert.equal(response.body.csrfToken, csrfToken);

    });


    // ------------------------------------------------
    // TEST 8: Normal user cannot access admin route
    // ------------------------------------------------

    it("should reject admin access for a normal user", async () => {

        const response = await agent
            .get("/api/admin/overview");

        assert.equal(response.status, 403);

    });


    // ------------------------------------------------
    // TEST 9: Missing CSRF token
    // ------------------------------------------------

    it("should reject logout-all without a CSRF header", async () => {

        const response = await agent
            .post("/api/auth/logout-all")
            .set("Origin", CLIENT_ORIGIN)
            .send({});

        assert.equal(response.status, 403);

        assert.equal(
            response.body.code,
            "CSRF_TOKEN_INVALID"
        );

    });


    // ------------------------------------------------
    // TEST 10: Incorrect CSRF token
    // ------------------------------------------------

    it("should reject an incorrect CSRF token", async () => {

        const response = await agent
            .post("/api/auth/logout-all")
            .set("Origin", CLIENT_ORIGIN)
            .set("X-CSRF-Token", "A".repeat(43))
            .send({});

        assert.equal(response.status, 403);

        assert.equal(
            response.body.code,
            "CSRF_TOKEN_INVALID"
        );

    });


    // ------------------------------------------------
    // TEST 11: Refresh token rotation
    // ------------------------------------------------

    it("should rotate the refresh token successfully", async () => {

        const beforeRefresh = await pool.query(
            `SELECT token_hash, token_family_id, revoked_at
       FROM refresh_tokens
       WHERE user_id = $1
       ORDER BY created_at`,
            [userId]
        );

        assert.equal(beforeRefresh.rowCount, 1);

        initialTokenFamilyId =
            beforeRefresh.rows[0].token_family_id;

        const response = await agent
            .post("/api/auth/refresh")
            .set("Origin", CLIENT_ORIGIN)
            .send({});

        assert.equal(response.status, 200);

        assert.equal(
            typeof response.body.csrfToken,
            "string"
        );

        // Refresh creates a new CSRF token.
        assert.notEqual(response.body.csrfToken, csrfToken);

        csrfToken = response.body.csrfToken;

        const afterRefresh = await pool.query(
            `SELECT token_hash, token_family_id, revoked_at
       FROM refresh_tokens
       WHERE user_id = $1
       ORDER BY created_at`,
            [userId]
        );

        assert.equal(afterRefresh.rowCount, 2);

        const activeTokens = afterRefresh.rows.filter(
            (token) => token.revoked_at === null
        );

        assert.equal(activeTokens.length, 1);

        // The token family should remain unchanged.
        assert.equal(
            activeTokens[0].token_family_id,
            initialTokenFamilyId
        );

        // Raw token hashes should differ after rotation.
        assert.notEqual(
            afterRefresh.rows[0].token_hash,
            activeTokens[0].token_hash
        );

        // Keep old/new access cookies for later revocation tests.
        currentAccessCookie = extractCookie(
            response.headers["set-cookie"],
            "access_token",
            "/api"
        );

        currentRefreshCookie = extractCookie(
            response.headers["set-cookie"],
            "refresh_token",
            "/api/auth"
        );

    });


    // ------------------------------------------------
    // TEST 12: /me after refresh
    // ------------------------------------------------

    it("should still authenticate after refresh", async () => {

        const response = await agent
            .get("/api/auth/me");

        assert.equal(response.status, 200);

        assert.equal(response.body.user.email, TEST_EMAIL);

        assert.equal(response.body.csrfToken, csrfToken);

    });


    // ------------------------------------------------
    // TEST 13: Successful logout-all
    // ------------------------------------------------

    it("should revoke all sessions when valid CSRF is provided", async () => {

        const response = await agent
            .post("/api/auth/logout-all")
            .set("Origin", CLIENT_ORIGIN)
            .set("X-CSRF-Token", csrfToken)
            .send({});

        assert.equal(response.status, 200);

        // Verify account token version was incremented.
        const userResult = await pool.query(
            `SELECT token_version
       FROM users
       WHERE id = $1`,
            [userId]
        );

        assert.equal(userResult.rows[0].token_version, 1);

        // Every refresh token must now be revoked.
        const activeTokens = await pool.query(
            `SELECT id
       FROM refresh_tokens
       WHERE user_id = $1
         AND revoked_at IS NULL`,
            [userId]
        );

        assert.equal(activeTokens.rowCount, 0);

    });


    // ------------------------------------------------
    // TEST 14: Old access JWT must be rejected
    // ------------------------------------------------

    it("should reject the old access JWT after logout-all", async () => {

        const response = await request(app)
            .get("/api/auth/me")
            .set("Cookie", currentAccessCookie);

        assert.equal(response.status, 401);

        assert.equal(response.body.code, "TOKEN_REVOKED");

    });


    // ------------------------------------------------
    // TEST 15: Old refresh token must be rejected
    // ------------------------------------------------

    it("should reject the old refresh token after logout-all", async () => {

        const response = await request(app)
            .post("/api/auth/refresh")
            .set("Origin", CLIENT_ORIGIN)
            .set("Cookie", currentRefreshCookie)
            .send({});

        assert.equal(response.status, 401);

    });

    // ------------------------------------------------
    // TEST 16: Login again after logout-all
    // ------------------------------------------------

    it("should allow login after logout-all using the original password", async () => {

        const response = await agent
            .post("/api/auth/login")
            .set("Origin", CLIENT_ORIGIN)
            .send({
                email: TEST_EMAIL,
                password: TEST_PASSWORD,
            });

        assert.equal(response.status, 200);

        csrfToken = response.body.csrfToken;

        // Keep this session's cookies for later tests.
        const setCookies = response.headers["set-cookie"];

        passwordChangeAccessCookie = extractCookie(
            setCookies,
            "access_token",
            "/api"
        );

        passwordChangeRefreshCookie = extractCookie(
            setCookies,
            "refresh_token",
            "/api/auth"
        );

    });

    // ------------------------------------------------
    // TEST 17: Incorrect current password
    // ------------------------------------------------

    it("should reject a password change with an incorrect current password", async () => {

        const response = await agent
            .patch("/api/auth/change-password")
            .set("Origin", CLIENT_ORIGIN)
            .set("X-CSRF-Token", csrfToken)
            .send({
                currentPassword: "Definitely-Wrong-Password!",
                newPassword: CHANGED_PASSWORD,
            });

        assert.equal(response.status, 403);

        assert.equal(
            response.body.code,
            "CURRENT_PASSWORD_INVALID"
        );

        // Token version must remain unchanged.
        const userResult = await pool.query(
            `SELECT token_version
     FROM users
     WHERE id = $1`,
            [userId]
        );

        assert.equal(userResult.rows[0].token_version, 1);

    });

    // ------------------------------------------------
    // TEST 18: Successful password change
    // ------------------------------------------------

    it("should change the password and revoke existing sessions", async () => {

        const response = await agent
            .patch("/api/auth/change-password")
            .set("Origin", CLIENT_ORIGIN)
            .set("X-CSRF-Token", csrfToken)
            .send({
                currentPassword: TEST_PASSWORD,
                newPassword: CHANGED_PASSWORD,
            });

        assert.equal(response.status, 200);

        // Verify account token version.
        const userResult = await pool.query(
            `SELECT
       token_version,
       password_changed_at,
       password_hash
     FROM users
     WHERE id = $1`,
            [userId]
        );

        assert.equal(userResult.rows[0].token_version, 2);

        assert.ok(userResult.rows[0].password_changed_at);

        assert.notEqual(
            userResult.rows[0].password_hash,
            TEST_PASSWORD
        );

        // Every refresh session should be revoked.
        const activeTokens = await pool.query(
            `SELECT id
     FROM refresh_tokens
     WHERE user_id = $1
       AND revoked_at IS NULL`,
            [userId]
        );

        assert.equal(activeTokens.rowCount, 0);

    });

    // ------------------------------------------------
    // TEST 19: Old access token rejected
    // ------------------------------------------------

    it("should reject the old access JWT after password change", async () => {

        const response = await request(app)
            .get("/api/auth/me")
            .set("Cookie", passwordChangeAccessCookie);

        assert.equal(response.status, 401);

        assert.equal(response.body.code, "TOKEN_REVOKED");

    });


    // ------------------------------------------------
    // TEST 20: Old refresh token rejected
    // ------------------------------------------------

    it("should reject the old refresh token after password change", async () => {

        const response = await request(app)
            .post("/api/auth/refresh")
            .set("Origin", CLIENT_ORIGIN)
            .set("Cookie", passwordChangeRefreshCookie)
            .send({});

        assert.equal(response.status, 401);

    });

    // ------------------------------------------------
    // TEST 21: Login with new password
    // ------------------------------------------------

    it("should allow login using the new password", async () => {

        const response = await agent
            .post("/api/auth/login")
            .set("Origin", CLIENT_ORIGIN)
            .send({
                email: TEST_EMAIL,
                password: CHANGED_PASSWORD,
            });

        assert.equal(response.status, 200);

        assert.equal(response.body.user.email, TEST_EMAIL);

        csrfToken = response.body.csrfToken;

        postChangeAccessCookie = extractCookie(
            response.headers["set-cookie"],
            "access_token",
            "/api"
        );

    });

    // ------------------------------------------------
    // TEST 22: Successful password reset
    // ------------------------------------------------

    it("should reset the password and invalidate existing sessions", async () => {

        // Create a known reset token for testing.
        resetTokenForTest = randomBytes(32).toString("base64url");

        const resetTokenHash = createHash("sha256")
            .update(resetTokenForTest)
            .digest("hex");

        await pool.query(
            `INSERT INTO password_reset_tokens
      (user_id, token_hash, expires_at)
     VALUES ($1, $2, NOW() + INTERVAL '15 minutes')`,
            [userId, resetTokenHash]
        );

        const response = await agent
            .post("/api/auth/reset-password")
            .set("Origin", CLIENT_ORIGIN)
            .send({
                token: resetTokenForTest,
                password: RESET_PASSWORD,
            });

        assert.equal(response.status, 200);

        // Verify the account version was incremented.
        const userResult = await pool.query(
            `SELECT
       token_version,
       password_changed_at,
       password_hash
     FROM users
     WHERE id = $1`,
            [userId]
        );

        assert.equal(userResult.rows[0].token_version, 3);

        assert.ok(userResult.rows[0].password_changed_at);

        assert.notEqual(
            userResult.rows[0].password_hash,
            RESET_PASSWORD
        );

        // The reset token must now be consumed.
        const tokenResult = await pool.query(
            `SELECT used_at
     FROM password_reset_tokens
     WHERE token_hash = $1`,
            [resetTokenHash]
        );

        assert.ok(tokenResult.rows[0].used_at !== null);

        // All refresh sessions must be revoked.
        const activeSessions = await pool.query(
            `SELECT id
     FROM refresh_tokens
     WHERE user_id = $1
       AND revoked_at IS NULL`,
            [userId]
        );

        assert.equal(activeSessions.rowCount, 0);

    });

    // ------------------------------------------------
    // TEST 23: Password reset token reuse
    // ------------------------------------------------

    it("should reject a password reset token that has already been used", async () => {

        const response = await agent
            .post("/api/auth/reset-password")
            .set("Origin", CLIENT_ORIGIN)
            .send({
                token: resetTokenForTest,
                password: "Another-New-Password-123!",
            });

        assert.equal(response.status, 400);

        assert.equal(
            response.body.code,
            "INVALID_OR_EXPIRED_RESET_TOKEN"
        );

    });

    // ------------------------------------------------
    // TEST 24: Old access JWT after password reset
    // ------------------------------------------------

    it("should reject an access JWT issued before password reset", async () => {

        const response = await request(app)
            .get("/api/auth/me")
            .set("Cookie", postChangeAccessCookie);

        assert.equal(response.status, 401);

        assert.equal(response.body.code, "TOKEN_REVOKED");

    });

    // ------------------------------------------------
    // TEST 25: Previous password rejected after reset
    // ------------------------------------------------

    it("should reject the password that was used before password reset", async () => {

        const response = await agent
            .post("/api/auth/login")
            .set("Origin", CLIENT_ORIGIN)
            .send({
                email: TEST_EMAIL,
                password: CHANGED_PASSWORD,
            });

        assert.equal(response.status, 401);

    });

    // ------------------------------------------------
    // TEST 26: New reset password accepted
    // ------------------------------------------------

    it("should allow login with the password selected during reset", async () => {

        const response = await agent
            .post("/api/auth/login")
            .set("Origin", CLIENT_ORIGIN)
            .send({
                email: TEST_EMAIL,
                password: RESET_PASSWORD,
            });

        assert.equal(response.status, 200);

        assert.equal(response.body.user.email, TEST_EMAIL);

        csrfToken = response.body.csrfToken;

    });

    // ------------------------------------------------
    // TEST 27: Promote user to admin
    // ------------------------------------------------

    it("should grant admin access after the database role changes", async () => {

        await pool.query(
            `UPDATE users
     SET role = 'admin'
     WHERE id = $1`,
            [userId]
        );

        const response = await agent
            .get("/api/admin/overview");

        assert.equal(response.status, 200);

    });

    // ------------------------------------------------
    // TEST 28: Remove admin permission
    // ------------------------------------------------

    it("should remove admin access immediately after a role change", async () => {

        await pool.query(
            `UPDATE users
     SET role = 'user'
     WHERE id = $1`,
            [userId]
        );

        const response = await agent
            .get("/api/admin/overview");

        assert.equal(response.status, 403);

    });

    // ------------------------------------------------
    // TEST 29: Untrusted Origin
    // ------------------------------------------------

    it("should reject state-changing requests from an untrusted origin", async () => {

        const response = await request(app)
            .post("/api/auth/login")
            .set("Origin", "http://evil.example")
            .send({
                email: TEST_EMAIL,
                password: RESET_PASSWORD,
            });

        assert.equal(response.status, 403);

    });

    // ------------------------------------------------
    // TEST 30: Login account rate limiting
    // ------------------------------------------------

    it("should block the sixth failed login attempt for one email", async () => {

        const statuses = [];

        for (let attempt = 1; attempt <= 6; attempt++) {

            const response = await request(app)
                .post("/api/auth/login")
                .set("Origin", CLIENT_ORIGIN)
                .send({
                    email: RATE_LIMIT_EMAIL,
                    password: "Incorrect-Password-123!",
                });

            statuses.push(response.status);

        }

        assert.deepEqual(
            statuses,
            [401, 401, 401, 401, 401, 429]
        );

    });

    // ------------------------------------------------
    // TEST 31: Expired password-reset token
    // ------------------------------------------------

    it("should reject an expired password-reset token", async () => {

        const expiredToken = randomBytes(32).toString("base64url");

        const expiredTokenHash = createHash("sha256")
            .update(expiredToken)
            .digest("hex");

        // The older created_at is intentional because our table
        // has a constraint requiring expires_at > created_at.
        await pool.query(
            `INSERT INTO password_reset_tokens
      (user_id, token_hash, created_at, expires_at)
     VALUES (
       $1,
       $2,
       NOW() - INTERVAL '2 hours',
       NOW() - INTERVAL '1 hour'
     )`,
            [userId, expiredTokenHash]
        );

        const response = await agent
            .post("/api/auth/reset-password")
            .set("Origin", CLIENT_ORIGIN)
            .send({
                token: expiredToken,
                password: "Another-Password-123!",
            });

        assert.equal(response.status, 400);

        assert.equal(
            response.body.code,
            "INVALID_OR_EXPIRED_RESET_TOKEN"
        );

    });

});