import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import {
  hostMatches,
  mapSerpApiResults,
  resetLiveBudget,
  scrapeRank,
} from "../services/rankScraper.js";

const savedEnv = {
  NODE_ENV: process.env.NODE_ENV,
  SERPAPI_KEY: process.env.SERPAPI_KEY,
  RANK_LIVE_DAILY_CAP: process.env.RANK_LIVE_DAILY_CAP,
  RANK_PAGES: process.env.RANK_PAGES,
};

const restoreEnv = () => {
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
};

const makeJsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

describe("rankProvider (SerpApi live mode and fallbacks)", () => {
  beforeEach(() => {
    resetLiveBudget();
    delete process.env.SERPAPI_KEY;
    delete process.env.RANK_LIVE_DAILY_CAP;
    process.env.RANK_PAGES = "2";
    process.env.NODE_ENV = "production";
  });

  afterEach(() => {
    mock.restoreAll();
    restoreEnv();
    resetLiveBudget();
  });

  it("mapSerpApiResults maps valid items, truncates snippets, skips missing links, and handles missing organic_results", () => {
    const longSnippet = "a".repeat(400);
    const fixture = {
      organic_results: [
        {
          position: 1,
          link: "https://www.alpha.example/post",
          title: "Alpha",
          snippet: longSnippet,
        },
        {
          position: 2,
          title: "No Link Item",
          snippet: "Should be skipped",
        },
        {
          link: "https://beta.example/guide",
          title: "Beta",
          snippet: "Short snippet",
        },
      ],
    };

    const mapped = mapSerpApiResults(fixture, 10);
    assert.equal(mapped.length, 2);
    assert.equal(mapped[0].position, 1);
    assert.equal(mapped[0].domain, "alpha.example");
    assert.equal(mapped[0].snippet.length, 300);
    assert.equal(mapped[1].position, 13);
    assert.equal(mapped[1].domain, "beta.example");
    assert.equal(mapped[1].title, "Beta");

    assert.deepEqual(mapSerpApiResults({}, 0), []);
    assert.deepEqual(mapSerpApiResults({ organic_results: null }, 0), []);
  });

  it("hostMatches matches exact domains and subdomains only", () => {
    assert.equal(hostMatches("blog.example.com", "example.com"), true);
    assert.equal(hostMatches("example.com", "example.com"), true);
    assert.equal(hostMatches("notexample.com", "example.com"), false);
  });

  it("returns simulated with not_configured when no key is set and never calls fetchImpl", async () => {
    let called = false;
    const fakeFetch = async () => {
      called = true;
      return makeJsonResponse({});
    };

    const result = await scrapeRank("seo audit", "example.com", {
      apiKey: "",
      fetchImpl: fakeFetch,
    });

    assert.equal(called, false);
    assert.equal(result.dataSource, "simulated");
    assert.equal(result.fallbackReason, "not_configured");
    assert.equal(result.targetResult, null);
  });

  it("returns live data with targetPosition and up to 10 non-matching competitors", async () => {
    const fakeFetch = async (url) => {
      const start = Number(new URL(url).searchParams.get("start") || "0");
      const results = Array.from({ length: 10 }, (_, i) => {
        const position = start + i + 1;
        const domain =
          position === 4
            ? "blog.example.com"
            : `comp-${position}.example`;
        return {
          position,
          link: `https://${domain}/page-${position}`,
          title: `Result ${position}`,
          snippet: `Snippet ${position}`,
        };
      });
      return makeJsonResponse({ organic_results: results });
    };

    const result = await scrapeRank("seo audit", "example.com", {
      apiKey: "test-key",
      fetchImpl: fakeFetch,
      pages: 2,
    });

    assert.equal(result.dataSource, "live");
    assert.equal(result.fallbackReason, null);
    assert.equal(result.targetPosition, 4);
    assert.equal(result.targetResult?.title, "Result 4");
    assert.equal(result.competitors.length, 10);
    assert.ok(
      result.competitors.every((c) => !hostMatches(c.domain, "example.com"))
    );
  });

  it("percent-encodes special characters in keyword query parameter", async () => {
    const requestedUrls = [];
    const fakeFetch = async (url) => {
      requestedUrls.push(String(url));
      return makeJsonResponse({ organic_results: [] });
    };

    await scrapeRank("a&b=c d", "example.com", {
      apiKey: "test-key",
      fetchImpl: fakeFetch,
      pages: 1,
    });

    assert.equal(requestedUrls.length, 1);
    const rawUrl = requestedUrls[0];
    assert.ok(rawUrl.includes("q=a%26b%3Dc+d") || rawUrl.includes("q=a%26b%3Dc%20d"));
    const parsed = new URL(rawUrl);
    assert.equal(parsed.searchParams.get("q"), "a&b=c d");
    assert.equal(parsed.searchParams.get("b"), null);
  });

  it("sanitizes logs and returns appropriate fallbackReason on HTTP 429 and network errors", async () => {
    const logs = [];
    mock.method(console, "warn", (...args) => {
      logs.push(args.join(" "));
    });

    const res429 = await scrapeRank("seo", "example.com", {
      apiKey: "test-key",
      pages: 1,
      fetchImpl: async () => makeJsonResponse({ error: "Too many requests" }, 429),
    });

    assert.equal(res429.dataSource, "simulated");
    assert.equal(res429.fallbackReason, "quota_exceeded");
    assert.ok(!JSON.stringify(res429).includes("test-key"));

    const resNetErr = await scrapeRank("seo", "example.com", {
      apiKey: "test-key",
      pages: 1,
      fetchImpl: async () => {
        throw new Error("Connection failed for https://serpapi.com/?api_key=test-key");
      },
    });

    assert.equal(resNetErr.dataSource, "simulated");
    assert.equal(resNetErr.fallbackReason, "provider_error");
    assert.ok(!JSON.stringify(resNetErr).includes("test-key"));

    for (const line of logs) {
      assert.ok(!line.includes("test-key"), `Secret leaked in log: ${line}`);
    }
  });

  it("stops calling fetchImpl and returns quota_exceeded once daily cap is reached", async () => {
    process.env.RANK_LIVE_DAILY_CAP = "2";
    resetLiveBudget();

    let calls = 0;
    const fakeFetch = async () => {
      calls += 1;
      return makeJsonResponse({ organic_results: [] });
    };

    const first = await scrapeRank("seo", "example.com", {
      apiKey: "test-key",
      fetchImpl: fakeFetch,
      pages: 2,
    });
    assert.equal(first.dataSource, "live");
    assert.equal(calls, 2);

    const second = await scrapeRank("seo", "example.com", {
      apiKey: "test-key",
      fetchImpl: fakeFetch,
      pages: 1,
    });
    assert.equal(second.dataSource, "simulated");
    assert.equal(second.fallbackReason, "quota_exceeded");
    assert.equal(calls, 2);
  });

  it("never calls network when NODE_ENV=test and no fetchImpl is supplied, even if SERPAPI_KEY is set", async () => {
    process.env.NODE_ENV = "test";
    process.env.SERPAPI_KEY = "test-key";

    let globalFetchCalled = false;
    mock.method(globalThis, "fetch", async () => {
      globalFetchCalled = true;
      throw new Error("Should not be called in test mode");
    });

    const result = await scrapeRank("seo", "example.com");
    assert.equal(globalFetchCalled, false);
    assert.equal(result.dataSource, "simulated");
    assert.equal(result.fallbackReason, "not_configured");
  });
});
