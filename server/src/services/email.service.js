import nodemailer from "nodemailer";

let transporter = null;

function getTransporter() {
  if (transporter) {
    return transporter;
  }

  // Your backend reads the SMTP server address from environment variables.
  const host = process.env.SMTP_HOST;

  // Never silently fall back to console logging in production.
  if (!host) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SMTP_HOST is not configured.");
    }

    return null;
  }

  const options = {
    host,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
  };

  if (process.env.SMTP_USER && process.env.SMTP_PASSWORD) {
    options.auth = {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD,
    };
  }

  transporter = nodemailer.createTransport(options);

  return transporter;
}


export async function sendPasswordResetEmail({ to, resetUrl }) {
  const mailer = getTransporter();

  // Development-only fallback.
  // The link is never returned through the API response.
  if (!mailer) {
    console.info(
      `[DEV ONLY] Password reset link for ${to}: ${resetUrl}`
    );

    return;
  }

  await mailer.sendMail({
    from: process.env.MAIL_FROM,
    to,

    subject: "Reset your AuthLab password",

    text: `
We received a request to reset your AuthLab password.

Use this link to choose a new password:

${resetUrl}

This link expires in 15 minutes.

If you did not request this, you can safely ignore this email.
    `,

    html: `
      <h2>Reset your AuthLab password</h2>

      <p>
        We received a request to reset your password.
      </p>

      <p>
        <a href="${resetUrl}">Reset my password</a>
      </p>

      <p>This link expires in 15 minutes.</p>

      <p>
        If you did not request this, you can safely ignore this email.
      </p>
    `,
  });
}

export async function sendEmailVerificationEmail({
  to,
  verificationUrl,
}) {
  const mailer = getTransporter();

  // Development-only fallback.
  if (!mailer) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Email transport is not configured.");
    }

    console.info(
      `[DEV ONLY] Email verification link for ${to}: ${verificationUrl}`
    );

    return;
  }

  await mailer.sendMail({
    from: process.env.MAIL_FROM,
    to,

    subject: "Verify your AuthLab email address",

    text: `
Welcome to AuthLab!

Please verify your email address using this link:

${verificationUrl}

This link expires in 24 hours.

If you did not create this account, you can ignore this email.
    `,

    html: `
      <h2>Welcome to AuthLab!</h2>

      <p>Please verify your email address to activate your account.</p>

      <p>
        <a href="${verificationUrl}">Verify my email address</a>
      </p>

      <p>This link expires in 24 hours.</p>

      <p>If you did not create this account, you can ignore this email.</p>
    `,
  });
}

export async function sendPasswordChangedEmail({ to }) {
  const mailer = getTransporter();

  if (!mailer) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Email transport is not configured.");
    }

    console.info(
      `[DEV ONLY] Password changed notification for ${to}`
    );

    return;
  }

  await mailer.sendMail({
    from: process.env.MAIL_FROM,
    to,

    subject: "Your AuthLab password was changed",

    text: `
Your AuthLab password was successfully changed.

All existing sessions have been invalidated.

If you did not make this change, please use the password recovery
process and secure your email account immediately.

Do not reply with your password.
    `,

    html: `
      <h2>Your AuthLab password was changed</h2>

      <p>
        Your password was successfully changed.
      </p>

      <p>
        All existing sessions have been invalidated.
      </p>

      <p>
        If you did not make this change, please use the password
        recovery process and secure your email account immediately.
      </p>
    `,
  });
}