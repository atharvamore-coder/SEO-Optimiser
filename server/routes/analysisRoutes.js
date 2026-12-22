import { Router } from "express";
import {
  analyze,
  deleteAnalysis,
  getAnalysis,
  listAnalyses,
} from "../controllers/analysisController.js";
import auth from "../middleware/auth.js";

const router = Router();

router.use(auth);

router.post("/analyze", analyze);
router.get("/list", listAnalyses);
router.get("/:id", getAnalysis);
router.delete("/:id", deleteAnalysis);

export default router;
