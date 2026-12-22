import mongoose from "mongoose";
import KeywordTracking from "../models/KeywordTracking.js";
import { scrapeRank } from "../services/rankScraper.js";

const MAX_TRACKED_KEYWORDS = 25;
const DOMAIN_REGEX =
  /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/;

const normalizeDomain = (raw) => {
  if (typeof raw !== "string" || !raw.trim()) {
    return null;
  }

  let candidate = raw.trim();
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  const hostname = parsed.hostname
    .toLowerCase()
    .replace(/\.+$/, "")
    .replace(/^www\./, "");

  if (!hostname || hostname.length > 253 || !DOMAIN_REGEX.test(hostname)) {
    return null;
  }

  return hostname;
};

export const trackKeyword = async (req, res) => {
  try {
    const userId = req.userId;
    const rawKeyword = req.body?.keyword;
    const rawDomain = req.body?.targetDomain;

    if (typeof rawKeyword !== "string") {
      return res.status(400).json({
        success: false,
        message: "Keyword is required (2 to 100 characters)",
      });
    }

    const keyword = rawKeyword.trim().toLowerCase();
    if (keyword.length < 2 || keyword.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Keyword must be between 2 and 100 characters",
      });
    }

    const targetDomain = normalizeDomain(rawDomain);
    if (!targetDomain) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid domain name",
      });
    }

    const existing = await KeywordTracking.findOne({
      userId,
      keyword,
      targetDomain,
    });

    const cacheHoursRaw = Number.parseFloat(process.env.RANK_CACHE_HOURS ?? "");
    const cacheHours =
      Number.isFinite(cacheHoursRaw) && cacheHoursRaw >= 0 ? cacheHoursRaw : 24;
    const cacheMaxAgeMs = cacheHours * 60 * 60 * 1000;

    if (
      existing &&
      existing.dataSource === "live" &&
      existing.lastChecked &&
      Date.now() - new Date(existing.lastChecked).getTime() < cacheMaxAgeMs
    ) {
      return res.status(200).json({
        success: true,
        data: existing,
        cached: true,
      });
    }

    if (!existing) {
      const count = await KeywordTracking.countDocuments({ userId });
      if (count >= MAX_TRACKED_KEYWORDS) {
        return res.status(403).json({
          success: false,
          message: `You can track up to ${MAX_TRACKED_KEYWORDS} keyword/domain pairs`,
        });
      }
    }

    const result = await scrapeRank(keyword, targetDomain);

    if (
      result.dataSource === "simulated" &&
      existing &&
      existing.dataSource === "live"
    ) {
      return res.status(200).json({
        success: true,
        data: existing,
        stale: true,
        warning:
          "Live data could not be refreshed; showing the last live result",
      });
    }

    const data = await KeywordTracking.findOneAndUpdate(
      { userId, keyword, targetDomain },
      {
        $set: {
          targetPosition: result.targetPosition,
          targetResult: result.targetResult ?? null,
          competitors: result.competitors,
          dataSource: result.dataSource,
          fallbackReason: result.fallbackReason ?? null,
          lastChecked: new Date(),
        },
        $setOnInsert: {
          userId,
          keyword,
          targetDomain,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );

    return res.status(201).json({
      success: true,
      data,
    });
  } catch (err) {
    console.error("Error tracking keyword:", err);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

export const listTrackedKeywords = async (req, res) => {
  try {
    const userId = req.userId;
    const data = await KeywordTracking.find({ userId })
      .select(
        "_id keyword targetDomain targetPosition dataSource fallbackReason lastChecked"
      )
      .sort({ lastChecked: -1 });

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (err) {
    console.error("Error listing tracked keywords:", err);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

export const getTrackedKeyword = async (req, res) => {
  try {
    const userId = req.userId;
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid tracking ID",
      });
    }

    const data = await KeywordTracking.findOne({ _id: id, userId });
    if (!data) {
      return res.status(404).json({
        success: false,
        message: "Tracked keyword not found",
      });
    }

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (err) {
    console.error("Error fetching tracked keyword:", err);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

export const deleteTrackedKeyword = async (req, res) => {
  try {
    const userId = req.userId;
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid tracking ID",
      });
    }

    const deleted = await KeywordTracking.findOneAndDelete({ _id: id, userId });
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Tracked keyword not found",
      });
    }

    return res.status(200).json({
      success: true,
    });
  } catch (err) {
    console.error("Error deleting tracked keyword:", err);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};
