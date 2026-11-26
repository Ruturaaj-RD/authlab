import { timingSafeEqual } from "node:crypto";

export function requireCsrfToken(req, res, next) {
  const submittedToken = req.get("X-CSRF-Token");
  const expectedToken = req.user?.csrfToken;

  if (
    typeof submittedToken !== "string" ||
    typeof expectedToken !== "string"
  ) {
    return res.status(403).json({
      code: "CSRF_TOKEN_INVALID",
      message: "Missing or invalid CSRF token"
    });
  }

  const submittedBuffer = Buffer.from(submittedToken, "utf8");
  const expectedBuffer = Buffer.from(expectedToken, "utf8");

  // timingSafeEqual requires equal-length buffers.
  if (
    submittedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(submittedBuffer, expectedBuffer)
  ) {
    return res.status(403).json({
      code: "CSRF_TOKEN_INVALID",
      message: "Missing or invalid CSRF token"
    });
  }

  next();
}