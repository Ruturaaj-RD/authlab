import { Router } from "express";

import { authenticate } from "../middleware/authenticate.js";

import { authorize } from "../middleware/authorize.js";

import {
  getAdminOverviewController,
} from "../controllers/admin.controller.js";


const router = Router();


router.get(

  "/overview",

  authenticate,

  authorize("admin"),

  getAdminOverviewController

);


export default router;