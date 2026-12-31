import { Router } from "express";
import { requireModerator } from "../middleware/moderatorAuth.js";
import {
  dismissFlags,
  listFlaggedReports,
  setReportVisibility,
} from "../services/moderation.js";

const router = Router();
router.use(requireModerator);

router.get("/flags", async (_req, res, next) => {
  try {
    return res.json(await listFlaggedReports());
  } catch (error) {
    return next(error);
  }
});

router.post("/reports/:id/hide", async (req, res, next) => {
  try {
    const report = await setReportVisibility(req.params.id, "hide");
    if (!report) return res.status(404).json({ error: "Report not found" });
    return res.json(report);
  } catch (error) {
    return next(error);
  }
});

router.post("/reports/:id/unhide", async (req, res, next) => {
  try {
    const report = await setReportVisibility(req.params.id, "unhide");
    if (!report) return res.status(404).json({ error: "Report not found" });
    return res.json(report);
  } catch (error) {
    return next(error);
  }
});

router.post("/reports/:id/dismiss", async (req, res, next) => {
  try {
    const report = await dismissFlags(req.params.id);
    if (!report) return res.status(404).json({ error: "Report not found" });
    return res.json(report);
  } catch (error) {
    return next(error);
  }
});

export default router;
