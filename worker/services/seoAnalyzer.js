import * as cheerio from "cheerio";

const STOPWORDS = new Set([
  "the", "be", "to", "of", "and", "a", "in", "that", "have", "it",
  "for", "not", "on", "with", "he", "as", "you", "do", "at", "this",
  "but", "his", "by", "from", "they", "we", "say", "her", "she", "or",
  "an", "will", "my", "one", "all", "would", "there", "their", "what", "so",
  "up", "out", "if", "about", "who", "get", "which", "go", "me", "when",
  "make", "can", "like", "time", "no", "just", "him", "know", "take", "people",
  "into", "year", "your", "good", "some", "could", "them", "see", "other", "than",
  "then", "now", "look", "only", "come", "its", "over", "think", "also", "back",
  "after", "use", "two", "how", "our", "work", "first", "well", "way", "even",
  "new", "want", "because", "any", "these", "give", "day", "most", "us",
]);

const SEVERITY_PENALTY = {
  critical: 15,
  warning: 7,
  info: 3,
};

const collapseText = (value) => String(value || "").replace(/\s+/g, " ").trim();

const getMetaContent = ($, attr, value) => {
  const lower = value.toLowerCase();
  let result = "";
  $("meta").each((_, el) => {
    const attrVal = $(el).attr(attr);
    if (attrVal && attrVal.toLowerCase() === lower) {
      result = collapseText($(el).attr("content"));
      return false;
    }
    return undefined;
  });
  return result;
};

const extractCharset = ($) => {
  const direct = collapseText($("meta[charset]").first().attr("charset"));
  if (direct) return direct;

  let fromHttpEquiv = "";
  $("meta[http-equiv]").each((_, el) => {
    if ($(el).attr("http-equiv")?.toLowerCase() === "content-type") {
      const content = $(el).attr("content") || "";
      const match = content.match(/charset\s*=\s*([^\s;]+)/i);
      if (match) {
        fromHttpEquiv = match[1].trim();
        return false;
      }
    }
    return undefined;
  });
  return fromHttpEquiv;
};

const clampScore = (score) => Math.max(0, Math.min(100, score));

export function analyzeHtml({ html, finalUrl, loadTime = 0, pageSize = 0 }) {
  const $ = cheerio.load(html || "");

  const metadata = {
    title: collapseText($("title").first().text()),
    description: getMetaContent($, "name", "description"),
    canonical: collapseText($('link[rel="canonical" i]').first().attr("href")),
    robots: getMetaContent($, "name", "robots"),
    language: collapseText($("html").first().attr("lang")),
    viewport: getMetaContent($, "name", "viewport"),
    charset: extractCharset($),
    openGraph: {
      title: getMetaContent($, "property", "og:title"),
      description: getMetaContent($, "property", "og:description"),
      image: getMetaContent($, "property", "og:image"),
      url: getMetaContent($, "property", "og:url"),
      type: getMetaContent($, "property", "og:type"),
    },
    twitter: {
      card:
        getMetaContent($, "name", "twitter:card") ||
        getMetaContent($, "property", "twitter:card"),
      title:
        getMetaContent($, "name", "twitter:title") ||
        getMetaContent($, "property", "twitter:title"),
      description:
        getMetaContent($, "name", "twitter:description") ||
        getMetaContent($, "property", "twitter:description"),
      image:
        getMetaContent($, "name", "twitter:image") ||
        getMetaContent($, "property", "twitter:image"),
    },
  };

  const extractHeadings = (tag, limit) => {
    const items = [];
    $(tag).each((_, el) => {
      const text = collapseText($(el).text());
      if (text) items.push(text);
    });
    return limit ? items.slice(0, limit) : items;
  };

  const headings = {
    h1: extractHeadings("h1"),
    h2: extractHeadings("h2", 30),
    h3: extractHeadings("h3", 30),
  };

  let baseUrl = null;
  try {
    baseUrl = new URL(finalUrl);
  } catch {
    baseUrl = null;
  }

  let internal = 0;
  let external = 0;
  $("a[href]").each((_, el) => {
    const rawHref = ($(el).attr("href") || "").trim();
    if (!rawHref) return;
    const lowerHref = rawHref.toLowerCase();
    if (
      lowerHref.startsWith("#") ||
      lowerHref.startsWith("mailto:") ||
      lowerHref.startsWith("tel:") ||
      lowerHref.startsWith("javascript:")
    ) {
      return;
    }

    if (!baseUrl) {
      internal += 1;
      return;
    }

    try {
      const resolved = new URL(rawHref, baseUrl);
      if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
        return;
      }
      if (resolved.hostname.toLowerCase() === baseUrl.hostname.toLowerCase()) {
        internal += 1;
      } else {
        external += 1;
      }
    } catch {
      // Skip malformed URLs
    }
  });

  const links = {
    internal,
    external,
    total: internal + external,
  };

  let imgTotal = 0;
  let imgWithAlt = 0;
  $("img").each((_, el) => {
    imgTotal += 1;
    const alt = ($(el).attr("alt") || "").trim();
    if (alt.length > 0) {
      imgWithAlt += 1;
    }
  });

  const images = {
    total: imgTotal,
    withAlt: imgWithAlt,
    withoutAlt: imgTotal - imgWithAlt,
  };

  $("script, style, noscript").remove();
  const bodyText = collapseText($("body").text());
  const allWords = bodyText ? bodyText.split(/\s+/) : [];
  const wordCount = allWords.length;

  const counts = new Map();
  const matches = bodyText.toLowerCase().match(/[a-z]{3,}/g) || [];
  for (const word of matches) {
    if (STOPWORDS.has(word)) continue;
    counts.set(word, (counts.get(word) || 0) + 1);
  }

  const keywords = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([word, count]) => ({
      word,
      count,
      density: wordCount > 0 ? Number(((count / wordCount) * 100).toFixed(2)) : 0,
    }));

  const issues = [];
  const addIssue = (severity, category, title, description, fix) => {
    issues.push({ severity, category, title, description, fix });
  };

  // Technical rules
  if (!metadata.viewport) {
    addIssue(
      "critical",
      "technical",
      "Missing viewport meta tag",
      "No responsive viewport meta tag was found on this page.",
      'Add <meta name="viewport" content="width=device-width, initial-scale=1.0"> inside <head>.'
    );
  }
  if (!metadata.canonical) {
    addIssue(
      "warning",
      "technical",
      "Missing canonical link",
      "This page does not declare a canonical URL.",
      'Add <link rel="canonical" href="..."> pointing to the preferred URL.'
    );
  }
  if (!metadata.language) {
    addIssue(
      "info",
      "technical",
      "Missing HTML lang attribute",
      "The <html> tag does not specify a language attribute.",
      'Add a lang attribute such as <html lang="en">.'
    );
  }
  if (!baseUrl || baseUrl.protocol !== "https:") {
    addIssue(
      "warning",
      "technical",
      "Page not served over HTTPS",
      "The final page URL does not use HTTPS.",
      "Serve the page over HTTPS and redirect HTTP traffic to HTTPS."
    );
  }
  if (metadata.robots.toLowerCase().includes("noindex")) {
    addIssue(
      "critical",
      "technical",
      "Page blocks search indexing",
      'The robots meta tag contains "noindex", preventing search engines from indexing this page.',
      'Remove "noindex" from the robots meta tag if the page should appear in search results.'
    );
  }
  if (!metadata.charset) {
    addIssue(
      "info",
      "technical",
      "Missing charset declaration",
      "No character encoding declaration was detected.",
      'Add <meta charset="UTF-8"> at the top of <head>.'
    );
  }

  // On-page rules
  if (!metadata.title) {
    addIssue(
      "critical",
      "onPage",
      "Missing page title",
      "The page does not have a <title> tag.",
      "Add a descriptive <title> tag between 30 and 60 characters."
    );
  } else if (metadata.title.length < 30 || metadata.title.length > 60) {
    addIssue(
      "warning",
      "onPage",
      "Title length outside recommended range",
      `The title is ${metadata.title.length} characters long (recommended: 30-60).`,
      "Adjust the <title> tag length to sit between 30 and 60 characters."
    );
  }

  if (!metadata.description) {
    addIssue(
      "critical",
      "onPage",
      "Missing meta description",
      "No meta description tag was found.",
      'Add <meta name="description" content="..."> between 70 and 160 characters.'
    );
  } else if (
    metadata.description.length < 70 ||
    metadata.description.length > 160
  ) {
    addIssue(
      "warning",
      "onPage",
      "Meta description length outside recommended range",
      `The meta description is ${metadata.description.length} characters long (recommended: 70-160).`,
      "Rewrite the meta description to be between 70 and 160 characters."
    );
  }

  if (!metadata.openGraph.title || !metadata.openGraph.image) {
    addIssue(
      "info",
      "onPage",
      "Incomplete Open Graph tags",
      "Either og:title or og:image is missing, which can reduce social link preview quality.",
      "Add both og:title and og:image meta tags inside <head>."
    );
  }
  if (!metadata.twitter.card) {
    addIssue(
      "info",
      "onPage",
      "Missing Twitter card tag",
      "No twitter:card meta tag was found.",
      'Add <meta name="twitter:card" content="summary_large_image"> inside <head>.'
    );
  }

  // Content rules
  if (headings.h1.length === 0) {
    addIssue(
      "critical",
      "content",
      "Missing H1 heading",
      "The page does not contain an <h1> heading.",
      "Add one clear <h1> heading that summarizes the page topic."
    );
  } else if (headings.h1.length > 1) {
    addIssue(
      "warning",
      "content",
      "Multiple H1 headings",
      `Found ${headings.h1.length} <h1> headings on the page.`,
      "Keep a single <h1> heading and use <h2>/<h3> for sub-sections."
    );
  }

  if (images.withoutAlt > 0) {
    addIssue(
      "warning",
      "content",
      `${images.withoutAlt} image(s) missing alt text`,
      `${images.withoutAlt} out of ${images.total} images do not have non-empty alt text.`,
      "Add descriptive alt attributes to meaningful images."
    );
  }

  if (wordCount < 300) {
    addIssue(
      "warning",
      "content",
      "Low word count",
      `The page has ${wordCount} words (recommended minimum: 300).`,
      "Expand the page with helpful, relevant content targeting your topic."
    );
  }

  // Performance rules
  if (loadTime > 3000) {
    addIssue(
      "warning",
      "performance",
      "Slow page load time",
      `The page took ${loadTime} ms to fetch (recommended: under 3000 ms).`,
      "Reduce server response time, compress assets, and optimize page delivery."
    );
  }
  if (pageSize > 1.5 * 1024 * 1024) {
    addIssue(
      "warning",
      "performance",
      "Large HTML page size",
      `The HTML document is ${(pageSize / 1024).toFixed(1)} KB (recommended: under 1536 KB).`,
      "Trim inline scripts/styles and unnecessary markup to shrink HTML payload size."
    );
  }

  const categories = {
    technical: 100,
    content: 100,
    onPage: 100,
    performance: 100,
  };

  for (const issue of issues) {
    categories[issue.category] -= SEVERITY_PENALTY[issue.severity] || 0;
  }

  for (const key of Object.keys(categories)) {
    categories[key] = clampScore(categories[key]);
  }

  const overallScore = Math.round(
    (categories.technical +
      categories.content +
      categories.onPage +
      categories.performance) /
      4
  );

  return {
    metadata,
    headings,
    links,
    images,
    keywords,
    issues,
    categories,
    overallScore,
    loadTime,
    pageSize,
    wordCount,
  };
}
