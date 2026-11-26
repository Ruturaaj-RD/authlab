import { pool } from "../config/db.js";


export async function getAdminOverview() {

  const result = await pool.query(

    `SELECT COUNT(*)::int AS total_users
     FROM users`

  );


  return {

    totalUsers: result.rows[0].total_users,

  };

}

// Why ::int?
// PostgreSQL's COUNT() returns a BIGINT. We're converting the result
// to an integer for our JavaScript response, which is sufficient
// for this small project.