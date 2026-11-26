// For every state-changing request, Express checks that the request originated 
// from our configured React application.

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function validateOrigin(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const configuredOrigin = process.env.CLIENT_ORIGIN;

  if (!configuredOrigin) {
    return res.status(500).json({
      message: "CLIENT_ORIGIN is not configured"
    });
  }

  const expectedOrigin = new URL(configuredOrigin).origin;

  const origin = req.get("Origin");
  const referer = req.get("Referer");

  let requestOrigin;

  if (origin) {
    requestOrigin = origin;
  } else if (referer) {
    try {
      requestOrigin = new URL(referer).origin;
    } catch {
      requestOrigin = null;
    }
  }

  if (!requestOrigin || requestOrigin === "null") {
    return res.status(403).json({
      message: "Request origin could not be verified"
    });
  }

  if (requestOrigin !== expectedOrigin) {
    return res.status(403).json({
      message: "Request origin is not allowed"
    });
  }

  next();
}


// This is an exact origin comparison, including scheme, hostname and port. 
// We deliberately do not use a loose check such as origin.includes("example.com").