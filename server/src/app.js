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
app.use(morgan("dev"));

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
    const result = await pool.query(`
      SELECT
        current_database() AS database,
        NOW() AS server_time
    `);

    res.status(200).json({
      status: "success",
      message: "Database connection successful!",

      database: result.rows[0].database,

      serverTime: result.rows[0].server_time,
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

export default app;