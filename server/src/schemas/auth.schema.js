import { z } from "zod";

export const registerSchema = z.object({

  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(100, "Name cannot exceed 100 characters"),

  email: z
    .string()
    .trim()
    .max(254, "Email is too long")
    .email("Please enter a valid email address")
    .transform((value) => value.toLowerCase()),

  password: z
    .string()
    .min(12, "Password must contain at least 12 characters")
    .max(128, "Password cannot exceed 128 characters"),

}).strict();

export const loginSchema = z.object({

  email: z
    .string()
    .trim()
    .max(254, "Email is too long")
    .email("Please enter a valid email address")
    .transform((value) => value.toLowerCase()),

  password: z
    .string()
    .min(1, "Password is required")
    .max(128, "Password cannot exceed 128 characters"),

}).strict();

export const forgotPasswordSchema = z.object({
    email: z
      .string()
      .trim()
      .max(254)
      .email()
      .transform((value) => value.toLowerCase()),
  })
  .strict();


export const resetPasswordSchema = z.object({
    token: z
      .string()
      .regex(
        /^[A-Za-z0-9_-]{43}$/,
        "Invalid reset token"
      ),

    password: z
      .string()
      .min(12, "Password must contain at least 12 characters")
      .max(128, "Password cannot exceed 128 characters"),
  })
  .strict();

  export const verifyEmailSchema = z.object({
    token: z
      .string()
      .regex(
        /^[A-Za-z0-9_-]{43}$/,
        "Invalid verification token"
      ),
  })
  .strict();


export const resendVerificationSchema = z.object({
    email: z
      .string()
      .trim()
      .max(254)
      .email()
      .transform((value) => value.toLowerCase()),
  })
  .strict();

  export const changePasswordSchema = z.object({
    currentPassword: z
      .string()
      .min(1)
      .max(128),

    newPassword: z
      .string()
      .min(12, "New password must contain at least 12 characters")
      .max(128, "New password cannot exceed 128 characters"),
  })
  .strict()
  .refine(
    (data) => data.currentPassword !== data.newPassword,
    {
      message: "New password must be different from your current password.",
      path: ["newPassword"],
    }
  );