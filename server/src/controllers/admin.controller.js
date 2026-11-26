import { getAdminOverview } from "../services/admin.service.js";


export async function getAdminOverviewController(req, res) {

  try {

    const overview = await getAdminOverview();


    return res.status(200).json({

      status: "success",

      message: "Admin overview retrieved successfully.",

      admin: {

        id: req.user.id,

        role: req.user.role,

      },

      statistics: overview,

    });


  } catch (error) {

    console.error("Admin overview error:", error);


    return res.status(500).json({

      status: "error",

      message: "Unable to retrieve admin overview.",

    });

  }

}