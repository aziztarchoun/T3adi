import { Router } from "express";
import { routeRiskRequestSchema } from "@road-safety-map/shared";
import { logError } from "../services/logError.js";
import { calculateRouteRisk, NoRouteError } from "../services/routes.js";

const router = Router();

router.get("/risk", async (req, res, next) => {
  const parsed = routeRiskRequestSchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid route coordinates" });
  }

  try {
    return res.json(await calculateRouteRisk(parsed.data));
  } catch (error) {
    if (error instanceof NoRouteError) {
      return res.status(404).json({ error: "No road found for this trip" });
    }
    logError("Route failed:", error);
    void next;
    return res.status(502).json({ error: "Unable to calculate route" });
  }
});

export default router;
