import path from "node:path";
import { fileURLToPath } from "node:url";

import "dotenv/config";

import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";

import { pool } from "./config/db.js";
import authRoutes from "./routes/auth.routes.js";
import adminRoutes from "./routes/admin.routes.js";

import { validateOrigin } from "./middleware/validateOrigin.js";

const app = express();

// Configure the reverse proxy
if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

// Define the React build directory
const currentFile = fileURLToPath(import.meta.url);

const currentDirectory = path.dirname(currentFile);

const clientDistPath = path.resolve(
  currentDirectory,
  "../../client/dist"
);

// Disable Express identification header
app.disable("x-powered-by");

// Security-related HTTP headers
app.use(helmet());

// Allow our React frontend to communicate with the backend
app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN,
    credentials: true,
  })
);

app.use(validateOrigin);

// Parse incoming JSON request bodies
app.use(express.json({ limit: "10kb" }));

// Parse cookies from incoming requests
app.use(cookieParser());

// Log incoming HTTP requests
app.use(
  morgan(
    process.env.NODE_ENV === "production"
      ? "combined"
      : "dev"
  )
);

// Authentication routes
app.use("/api/auth", authRoutes);

//Admin routes
app.use("/api/admin", adminRoutes);

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "success",
    message: "AuthLab API is running!",
  });
});

// Database health check
app.get("/api/health/db", async (req, res) => {
  try {
    const result = await pool.query("SELECT 1");

    res.status(200).json({
      status: "success",
      message: "Database connection successful!",
    });

  } catch (error) {
    console.error(
      "Database health check failed:",
      error.message
    );

    res.status(503).json({
      status: "error",
      message: "Database unavailable",
    });
  }
});

// Serve React's built files

if (process.env.NODE_ENV === "production") {
  // Serve React's generated static assets.
  app.use(
    express.static(clientDistPath, {
      index: false,
    })
  );

  // Send React's index.html for frontend routes.
  app.get("/{*splat}", (req, res, next) => {
    // Unknown API routes should remain API 404s,
    // not return the React application HTML.
    if (
      req.path === "/api" ||
      req.path.startsWith("/api/")
    ) {
      return next();
    }

    res.sendFile(
      path.join(clientDistPath, "index.html"),
      (error) => {
        if (error) {
          next(error);
        }
      }
    );
  });
}

export default app;