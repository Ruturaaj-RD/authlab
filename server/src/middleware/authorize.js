import { pool } from "../config/db.js";


export function authorize(...allowedRoles) {

  return async (req, res, next) => {

    // STEP 1: Check whether authentication happened first

    if (!req.user?.id) {

      return res.status(401).json({

        status: "error",

        message: "Authentication required.",

      });

    }


    try {

      // STEP 2: Retrieve the user's CURRENT role from PostgreSQL

      const result = await pool.query(

        `SELECT role
         FROM users
         WHERE id = $1
         LIMIT 1`,

        [req.user.id]

      );


      // STEP 3: Check whether the account still exists

      if (result.rowCount === 0) {

        return res.status(401).json({

          status: "error",

          message: "User account not found.",

        });

      }


      const currentRole = result.rows[0].role;


      // STEP 4: Attach the current role to the request

      req.user.role = currentRole;


      // STEP 5: Check whether the role is permitted

      if (!allowedRoles.includes(currentRole)) {

        return res.status(403).json({

          status: "error",

          message: "You do not have permission to access this resource.",

        });

      }


      // STEP 6: Allow the request to continue

      return next();


    } catch (error) {

      console.error("Authorization error:", error);


      return res.status(500).json({

        status: "error",

        message: "Unable to verify user permissions.",

      });

    }

  };

}