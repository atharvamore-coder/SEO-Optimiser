import mongoose from "mongoose";

const keywordSchema = new mongoose.Schema(
  {
    word: { type: String, required: true },
    count: { type: Number, required: true },
    density: { type: Number, required: true },
  },
  { _id: false }
);

const issueSchema = new mongoose.Schema(
  {
    severity: {
      type: String,
      enum: ["critical", "warning", "info"],
      required: true,
    },
    category: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    fix: { type: String, required: true },
  },
  { _id: false }
);

const analysisSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    url: {
      type: String,
      required: true,
    },
    overallScore: {
      type: Number,
      default: 0,
    },
    categories: {
      technical: { type: Number, default: 0 },
      content: { type: Number, default: 0 },
      onPage: { type: Number, default: 0 },
      performance: { type: Number, default: 0 },
    },
    metadata: {
      title: { type: String, default: "" },
      description: { type: String, default: "" },
      canonical: { type: String, default: "" },
      robots: { type: String, default: "" },
      language: { type: String, default: "" },
      viewport: { type: String, default: "" },
      charset: { type: String, default: "" },
      openGraph: {
        title: { type: String, default: "" },
        description: { type: String, default: "" },
        image: { type: String, default: "" },
        url: { type: String, default: "" },
        type: { type: String, default: "" },
      },
      twitter: {
        card: { type: String, default: "" },
        title: { type: String, default: "" },
        description: { type: String, default: "" },
        image: { type: String, default: "" },
      },
    },
    headings: {
      h1: { type: [String], default: [] },
      h2: { type: [String], default: [] },
      h3: { type: [String], default: [] },
    },
    links: {
      internal: { type: Number, default: 0 },
      external: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
    },
    images: {
      total: { type: Number, default: 0 },
      withAlt: { type: Number, default: 0 },
      withoutAlt: { type: Number, default: 0 },
    },
    keywords: {
      type: [keywordSchema],
      default: [],
    },
    issues: {
      type: [issueSchema],
      default: [],
    },
    loadTime: {
      type: Number,
      default: 0,
    },
    pageSize: {
      type: Number,
      default: 0,
    },
    wordCount: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ["pending", "scraping", "analyzing", "completed", "failed"],
      default: "pending",
    },
    error: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

const Analysis = mongoose.model("Analysis", analysisSchema);

export default Analysis;
