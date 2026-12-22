import { createHash } from "node:crypto";

const COMPETITOR_NAMES = [
  "alpha",
  "beacon",
  "cobalt",
  "delta",
  "ember",
  "falcon",
  "granite",
  "harbor",
  "indigo",
  "juniper",
  "keystone",
  "lantern",
  "meridian",
  "nimbus",
  "orchid",
  "prism",
  "quartz",
  "redwood",
  "summit",
  "timber",
];

const SERPAPI_ENDPOINT = "https://serpapi.com/search.json";
const PROVIDER_TIMEOUT_MS = 10_000;
const QUOTA_ERROR_PATTERN = /run(?:ning)? out of search|searches left|quota|limit/i;

let budgetDayUtc = "";
let budgetUsed = 0;

const getUtcDay = () => new Date().toISOString().slice(0, 10);

const syncBudgetDay = () => {
  const today = getUtcDay();
  if (today !== budgetDayUtc) {
    budgetDayUtc = today;
    budgetUsed = 0;
  }
};

const getDailyCap = () => {
  const parsed = Number.parseInt(process.env.RANK_LIVE_DAILY_CAP ?? "", 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 8;
  return parsed;
};

// Test-only helper to reset the in-memory UTC daily live provider call counter
export function resetLiveBudget() {
  budgetDayUtc = getUtcDay();
  budgetUsed = 0;
}

class ProviderError extends Error {
  constructor(reason, status = null) {
    super(reason);
    this.name = "ProviderError";
    this.reason = reason;
    this.status = status;
  }
}

const slugify = (value) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "search";

const normalizeHost = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\.+$/, "")
    .replace(/^www\./, "");

const validatePages = (value) => {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 2) {
    return parsed;
  }
  return 2;
};

const validateCode = (value, fallback) => {
  const cleaned = String(value ?? "").trim().toLowerCase();
  if (/^[a-z]{2}$/.test(cleaned)) {
    return cleaned;
  }
  return fallback;
};

// Deterministic simulation using SHA-256 hashes (no network, no randomness, no Date)
export async function simulateRank(keyword, targetDomain) {
  const normalizedKeyword = String(keyword || "").trim().toLowerCase();
  const normalizedDomain = String(targetDomain || "").trim().toLowerCase();

  const domainDigest = createHash("sha256").update(normalizedDomain).digest();
  const keywordDigest = createHash("sha256").update(normalizedKeyword).digest();

  const targetPosition = (domainDigest.readUInt32BE(0) % 20) + 1;

  const positions = [];
  const maxPos = targetPosition > 10 ? 10 : 11;
  for (let pos = 1; pos <= maxPos; pos += 1) {
    if (pos !== targetPosition) {
      positions.push(pos);
    }
  }

  const slug = slugify(normalizedKeyword);
  const startIndex = keywordDigest.readUInt32BE(0) % COMPETITOR_NAMES.length;
  const usedDomains = new Set();
  const competitors = [];

  let cursor = startIndex;
  for (const position of positions) {
    let domain = "";
    for (let tries = 0; tries < COMPETITOR_NAMES.length; tries += 1) {
      const name = COMPETITOR_NAMES[cursor % COMPETITOR_NAMES.length];
      cursor += 1;
      const candidate = `competitor-${name}.example`;
      if (candidate !== normalizedDomain && !usedDomains.has(candidate)) {
        domain = candidate;
        usedDomains.add(candidate);
        break;
      }
    }

    const snippetText = `Simulated ranking summary exploring ${normalizedKeyword} with practical guides, checklists, and examples at position ${position}.`;

    competitors.push({
      position,
      url: `https://www.${domain}/${slug}`,
      domain,
      title: `Top result for ${normalizedKeyword} #${position}`,
      snippet: snippetText.slice(0, 300),
    });
  }

  return {
    targetPosition,
    competitors,
    dataSource: "simulated",
  };
}

export function mapSerpApiResults(json, startOffset = 0) {
  const items = Array.isArray(json?.organic_results)
    ? json.organic_results
    : [];
  const mapped = [];

  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    if (!item || typeof item.link !== "string" || !item.link.trim()) {
      continue;
    }

    let parsed;
    try {
      parsed = new URL(item.link.trim());
    } catch {
      continue;
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      continue;
    }

    const position =
      typeof item.position === "number" && Number.isFinite(item.position)
        ? item.position
        : startOffset + index + 1;

    mapped.push({
      position,
      url: parsed.toString(),
      domain: normalizeHost(parsed.hostname),
      title: typeof item.title === "string" ? item.title : "",
      snippet:
        typeof item.snippet === "string" ? item.snippet.slice(0, 300) : "",
    });
  }

  return mapped;
}

export function hostMatches(domain, target) {
  const cleanDomain = normalizeHost(domain);
  const cleanTarget = normalizeHost(target);
  if (!cleanDomain || !cleanTarget) {
    return false;
  }
  return cleanDomain === cleanTarget || cleanDomain.endsWith(`.${cleanTarget}`);
}

export async function fetchLiveRank(keyword, targetDomain, options = {}) {
  const {
    apiKey,
    fetchImpl = globalThis.fetch,
    pages = process.env.RANK_PAGES,
    country = process.env.RANK_COUNTRY,
    language = process.env.RANK_LANGUAGE,
  } = options;

  const validPages = validatePages(pages);
  const validCountry = validateCode(country, "in");
  const validLanguage = validateCode(language, "en");

  syncBudgetDay();
  const dailyCap = getDailyCap();
  if (budgetUsed + validPages > dailyCap) {
    throw new ProviderError("quota_exceeded", null);
  }

  const allResults = [];

  for (let pageIndex = 0; pageIndex < validPages; pageIndex += 1) {
    const params = new URLSearchParams({
      engine: "google",
      q: String(keyword || ""),
      api_key: String(apiKey || ""),
      gl: validCountry,
      hl: validLanguage,
      start: String(pageIndex * 10),
    });

    const url = new URL(SERPAPI_ENDPOINT);
    url.search = params.toString();

    budgetUsed += 1;

    let res;
    try {
      res = await fetchImpl(url.toString(), {
        signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
      });
    } catch {
      throw new ProviderError("provider_error", null);
    }

    if (!res || !res.ok) {
      const status = typeof res?.status === "number" ? res.status : null;
      const reason = status === 429 ? "quota_exceeded" : "provider_error";
      throw new ProviderError(reason, status);
    }

    let json;
    try {
      json = await res.json();
    } catch {
      throw new ProviderError("provider_error", res.status ?? null);
    }

    if (typeof json?.error === "string" && json.error.trim()) {
      const reason = QUOTA_ERROR_PATTERN.test(json.error)
        ? "quota_exceeded"
        : "provider_error";
      throw new ProviderError(reason, res.status ?? null);
    }

    allResults.push(...mapSerpApiResults(json, pageIndex * 10));
  }

  allResults.sort((a, b) => a.position - b.position);

  const normalizedTarget = normalizeHost(targetDomain);
  const match = allResults.find((item) =>
    hostMatches(item.domain, normalizedTarget)
  );

  const targetResult = match
    ? {
        position: match.position,
        url: match.url,
        title: match.title,
        snippet: match.snippet,
      }
    : null;
  const targetPosition = match ? match.position : null;
  const competitors = allResults
    .filter((item) => !hostMatches(item.domain, normalizedTarget))
    .slice(0, 10);

  return {
    targetPosition,
    targetResult,
    competitors,
    dataSource: "live",
    fallbackReason: null,
  };
}

export async function scrapeRank(keyword, targetDomain, options = {}) {
  if (process.env.NODE_ENV === "test" && !options.fetchImpl) {
    return {
      ...(await simulateRank(keyword, targetDomain)),
      targetResult: null,
      fallbackReason: "not_configured",
    };
  }

  const rawKey = options.apiKey ?? process.env.SERPAPI_KEY;
  const apiKey = typeof rawKey === "string" ? rawKey.trim() : "";

  if (!apiKey) {
    return {
      ...(await simulateRank(keyword, targetDomain)),
      targetResult: null,
      fallbackReason: "not_configured",
    };
  }

  try {
    return await fetchLiveRank(keyword, targetDomain, { ...options, apiKey });
  } catch (err) {
    const reason =
      err?.reason === "quota_exceeded" ? "quota_exceeded" : "provider_error";
    const status = typeof err?.status === "number" ? err.status : null;
    console.warn(
      status !== null
        ? `Live rank lookup failed: ${reason} (HTTP ${status})`
        : `Live rank lookup failed: ${reason}`
    );

    return {
      ...(await simulateRank(keyword, targetDomain)),
      targetResult: null,
      fallbackReason: reason,
    };
  }
}
