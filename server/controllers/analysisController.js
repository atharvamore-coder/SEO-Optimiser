import mongoose from "mongoose";
import Analysis from "../models/Analysis.js";
import User from "../models/User.js";
import { enqueueAnalysis } from "../config/queue.js";
import { validateUrl } from "../services/urlValidator.js";

const ACTIVE_STATUSES = ["pending", "scraping", "analyzing"];
const MAX_ACTIVE_PER_WINDOW = 3;
const ACTIVE_WINDOW_MS = 5 * 60 * 1000;

export const analyze = async (req, res) => {
  try {
    const userId = req.userId;
    const rawUrl = req.body?.url;

    if (typeof rawUrl !== "string" || !rawUrl.trim()) {
      return res.status(400).json({
        success: false,
        message: "URL is required",
      });
    }

    let validatedUrl;
    try {
      validatedUrl = await validateUrl(rawUrl);
    } catch (err) {
      return res.status(400).json({
        success: false,
        message: err.message || "Invalid URL",
      });
    }

    const windowStart = new Date(Date.now() - ACTIVE_WINDOW_MS);
    const activeCount = await Analysis.countDocuments({
      userId,
      status: { $in: ACTIVE_STATUSES },
      createdAt: { $gte: windowStart },
    });

    if (activeCount >= MAX_ACTIVE_PER_WINDOW) {
      return res.status(429).json({
        success: false,
        message: "Too many analyses in progress. Please wait a few minutes.",
      });
    }

    const analysis = await Analysis.create({
      userId,
      url: validatedUrl,
      status: "pending",
    });

    await User.findByIdAndUpdate(userId, {
      $inc: { analysisCount: 1 },
      $set: { lastAnalysisDate: new Date() },
    });

    try {
      await enqueueAnalysis(analysis._id);
    } catch (err) {
      console.error("Failed to enqueue analysis job:", analysis._id, err);
      try {
        analysis.status = "failed";
        analysis.error = "The analysis queue is unavailable, try again later";
        await analysis.save();
      } catch (saveErr) {
        console.error("Failed to mark analysis as failed:", analysis._id, saveErr);
      }
      return res.status(503).json({
        success: false,
        message: "The analysis queue is unavailable, try again later",
      });
    }

    return res.status(201).json({
      success: true,
      analysisId: analysis._id,
    });
  } catch (err) {
    console.error("Error creating analysis:", err);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

export const listAnalyses = async (req, res) => {
  try {
    const userId = req.userId;
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const rawLimit = Number.parseInt(req.query.limit, 10) || 12;
    const limit = Math.min(50, Math.max(1, rawLimit));
    const skip = (page - 1) * limit;

    const [analyses, total] = await Promise.all([
      Analysis.find({ userId })
        .select("_id url overallScore categories status createdAt")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Analysis.countDocuments({ userId }),
    ]);

    const pages = Math.max(1, Math.ceil(total / limit));

    return res.status(200).json({
      success: true,
      analyses,
      total,
      page,
      pages,
    });
  } catch (err) {
    console.error("Error listing analyses:", err);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

export const getAnalysis = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid analysis ID",
      });
    }

    const analysis = await Analysis.findById(id);
    if (!analysis || analysis.userId.toString() !== req.userId.toString()) {
      return res.status(404).json({
        success: false,
        message: "Analysis not found",
      });
    }

    return res.status(200).json({
      success: true,
      analysis,
    });
  } catch (err) {
    console.error("Error fetching analysis:", err);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

export const deleteAnalysis = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid analysis ID",
      });
    }

    const analysis = await Analysis.findById(id);
    if (!analysis || analysis.userId.toString() !== req.userId.toString()) {
      return res.status(404).json({
        success: false,
        message: "Analysis not found",
      });
    }

    await Analysis.findByIdAndDelete(id);
    return res.status(200).json({
      success: true,
    });
  } catch (err) {
    console.error("Error deleting analysis:", err);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};
