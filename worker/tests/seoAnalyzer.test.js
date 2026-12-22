import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyzeHtml } from "../services/seoAnalyzer.js";

const buildWords = (count) =>
  Array.from(
    { length: count },
    (_, i) => (i % 5 === 0 ? "search" : i % 3 === 0 ? "optimization" : "content")
  ).join(" ");

describe("seoAnalyzer", () => {
  it("gives a complete good HTML page no critical issues and score >= 85", () => {
    const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Complete Guide to Technical SEO Audits and Performance</title>
    <meta name="description" content="Learn how to audit meta tags, headings, links, images, and technical signals to improve search visibility and page performance effectively." />
    <link rel="canonical" href="https://example.com/seo-guide" />
    <meta property="og:title" content="Complete Guide to Technical SEO Audits" />
    <meta property="og:image" content="https://example.com/og-image.png" />
    <meta property="og:url" content="https://example.com/seo-guide" />
    <meta property="og:type" content="article" />
    <meta name="twitter:card" content="summary_large_image" />
  </head>
  <body>
    <h1>Complete Guide to Technical SEO Audits</h1>
    <h2>On-Page Fundamentals</h2>
    <p>${buildWords(320)}</p>
    <img src="https://example.com/diagram.png" alt="SEO audit checklist diagram" />
    <a href="/checklist">Checklist</a>
    <a href="https://other.example.org/resource">External Resource</a>
  </body>
</html>`;

    const result = analyzeHtml({
      html,
      finalUrl: "https://example.com/seo-guide",
      loadTime: 450,
      pageSize: 12000,
    });

    const criticalIssues = result.issues.filter((i) => i.severity === "critical");
    assert.equal(criticalIssues.length, 0);
    assert.ok(result.overallScore >= 85, `Expected >= 85, got ${result.overallScore}`);
  });

  it("reports critical issues for title, description, and H1 on bare HTML", () => {
    const result = analyzeHtml({
      html: "<html><body>hi</body></html>",
      finalUrl: "https://example.com/",
      loadTime: 100,
      pageSize: 30,
    });

    const criticalTitles = result.issues
      .filter((i) => i.severity === "critical")
      .map((i) => i.title.toLowerCase());

    assert.ok(criticalTitles.some((t) => t.includes("title")));
    assert.ok(criticalTitles.some((t) => t.includes("description")));
    assert.ok(criticalTitles.some((t) => t.includes("h1")));
  });

  it("counts internal/external links accurately and ignores mailto links", () => {
    const html = `<html><body>
      <a href="/about">About</a>
      <a href="contact">Contact</a>
      <a href="https://example.com/blog">Blog</a>
      <a href="https://external.example.net/docs">External Docs</a>
      <a href="mailto:hello@example.com">Email Us</a>
      <a href="#section">Anchor</a>
      <a href="tel:+15551234567">Phone</a>
      <a href="javascript:void(0)">JS</a>
    </body></html>`;

    const result = analyzeHtml({
      html,
      finalUrl: "https://example.com/page",
      loadTime: 200,
      pageSize: 500,
    });

    assert.equal(result.links.internal, 3);
    assert.equal(result.links.external, 1);
    assert.equal(result.links.total, result.links.internal + result.links.external);
    assert.equal(result.links.total, 4);
  });
});
