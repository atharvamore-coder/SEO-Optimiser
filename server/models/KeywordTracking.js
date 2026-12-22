import mongoose from "mongoose";

const competitorSchema = new mongoose.Schema(
  {
    position: { type: Number, required: true },
    url: { type: String, required: true },
    domain: { type: String, required: true },
    title: { type: String, required: true },
    snippet: { type: String, required: true, maxlength: 300 },
  },
  { _id: false }
);

const targetResultSchema = new mongoose.Schema(
  {
    position: { type: Number },
    url: { type: String },
    title: { type: String },
    snippet: { type: String, maxlength: 300 },
  },
  { _id: false }
);

const keywordTrackingSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    keyword: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 100,
    },
    targetDomain: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    targetPosition: {
      type: Number,
      min: 1,
      max: 20,
      default: null,
    },
    targetResult: {
      type: targetResultSchema,
      default: null,
    },
    competitors: {
      type: [competitorSchema],
      default: [],
    },
    dataSource: {
      type: String,
      enum: ["simulated", "live"],
      default: "simulated",
    },
    fallbackReason: {
      type: String,
      enum: ["not_configured", "quota_exceeded", "provider_error"],
      default: null,
    },
    lastChecked: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

keywordTrackingSchema.index(
  { userId: 1, keyword: 1, targetDomain: 1 },
  { unique: true }
);

const KeywordTracking = mongoose.model(
  "KeywordTracking",
  keywordTrackingSchema
);

export default KeywordTracking;
