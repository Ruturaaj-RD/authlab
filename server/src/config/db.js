import pg from "pg";

const { Pool } = pg;

const databaseConfig = process.env.DATABASE_URL
  ? {
      connectionString: process.env.DATABASE_URL,

      // Render's internal connection doesn't require TLS.
      // Set DATABASE_SSL=true when using a connection
      // that requires TLS.
      ...(process.env.DATABASE_SSL === "true"
        ? {
            ssl: {
              rejectUnauthorized: true,
            },
          }
        : {}),
    }
  : {
      // Local development and integration testing.
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT) || 5432,
      database: process.env.DB_NAME,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
    };

export const pool = new Pool({
  ...databaseConfig,

  max: 10,

  idleTimeoutMillis: 30000,

  connectionTimeoutMillis: 5000,
});

pool.on("error", (error) => {
  console.error(
    "Unexpected database pool error:",
    error.message
  );
});