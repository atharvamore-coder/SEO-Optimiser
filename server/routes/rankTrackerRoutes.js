import { Router } from "express";
import {
  deleteTrackedKeyword,
  getTrackedKeyword,
  listTrackedKeywords,
  trackKeyword,
} from "../controllers/rankTrackerController.js";
import auth from "../middleware/auth.js";

const router = Router();

router.use(auth);

router.post("/track", trackKeyword);
router.get("/list", listTrackedKeywords);
router.get("/:id", getTrackedKeyword);
router.delete("/:id", deleteTrackedKeyword);

export default router;
