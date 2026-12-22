import Analysis from "../models/Analysis.js";
import { fetchHtml } from "./safeFetch.js";
import { analyzeHtml } from "./seoAnalyzer.js";

export async function runAnalysis(analysisId) {
  const analysis = await Analysis.findById(analysisId);
  if (!analysis) {
    return;
  }

  analysis.status = "scraping";
  await analysis.save();

  const page = await fetchHtml(analysis.url);

  analysis.status = "analyzing";
  await analysis.save();

  const result = analyzeHtml(page);

  analysis.url = page.finalUrl || analysis.url;
  analysis.overallScore = result.overallScore;
  analysis.categories = result.categories;
  analysis.metadata = result.metadata;
  analysis.headings = result.headings;
  analysis.links = result.links;
  analysis.images = result.images;
  analysis.keywords = result.keywords;
  analysis.issues = result.issues;
  analysis.loadTime = result.loadTime;
  analysis.pageSize = result.pageSize;
  analysis.wordCount = result.wordCount;
  analysis.status = "completed";
  analysis.error = null;
  await analysis.save();
}
