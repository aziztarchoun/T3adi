import { Router } from "express";
import { z } from "zod";
import { logError } from "../services/logError.js";
import {
  resolveGoogleMapsLink,
  reverseGeocode,
  searchPlaces,
} from "../services/search.js";

const router = Router();

const langSchema = z.enum(["ar", "fr", "en"]).default("fr");
const latSchema = z.coerce.number().min(-90).max(90);
const lngSchema = z.coerce.number().min(-180).max(180);

const searchQuerySchema = z.object({
  q: z.string().trim().min(2).max(120),
  lat: latSchema.optional(),
  lng: lngSchema.optional(),
  lang: langSchema,
});
const reverseQuerySchema = z.object({
  lat: latSchema,
  lng: lngSchema,
  lang: langSchema,
});
const linkQuerySchema = z.object({
  url: z.string().trim().min(10).max(2_000),
  lang: langSchema,
});

router.get("/", async (req, res) => {
  const parsed = searchQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res
      .status(400)
      .json({ error: "A search query of at least 2 characters is required" });
  }

  const { q, lat, lng, lang } = parsed.data;
  const origin = lat !== undefined && lng !== undefined ? { lat, lng } : null;
  try {
    return res.json({ results: await searchPlaces(q, origin, lang) });
  } catch (error) {
    logError("Search failed:", error);
    return res.status(502).json({ error: "Search provider unavailable" });
  }
});

router.get("/reverse", async (req, res) => {
  const parsed = reverseQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid coordinates" });
  }

  const { lat, lng, lang } = parsed.data;
  try {
    return res.json({ place: await reverseGeocode({ lat, lng }, lang) });
  } catch (error) {
    logError("Search failed:", error);
    return res.status(502).json({ error: "Search provider unavailable" });
  }
});

router.get("/link", async (req, res) => {
  const parsed = linkQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid Google Maps link" });
  }

  try {
    const place = await resolveGoogleMapsLink(
      parsed.data.url,
      parsed.data.lang,
    );
    if (!place) {
      return res.status(404).json({ error: "Place not found in this link" });
    }
    return res.json({ place });
  } catch (error) {
    logError("Search failed:", error);
    return res.status(502).json({ error: "Unable to open this link" });
  }
});

export default router;
