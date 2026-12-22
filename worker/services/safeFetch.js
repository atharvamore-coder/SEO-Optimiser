import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import { isPrivateIp, validateUrl } from "./urlValidator.js";

const MAX_REDIRECTS = 5;
const TOTAL_TIMEOUT_MS = 15_000;
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const RETRYABLE_CODES = new Set([
  "ETIMEDOUT",
  "ESOCKETTIMEDOUT",
  "ECONNRESET",
  "ECONNREFUSED",
  "EAI_AGAIN",
]);

const createFetchError = (message, retryable = false) => {
  const err = new Error(message);
  err.retryable = retryable;
  return err;
};

const tagNetworkError = (err) => {
  if (!err || typeof err !== "object") {
    return createFetchError("Request failed", false);
  }
  if (typeof err.retryable === "boolean") {
    return err;
  }
  const code = err.code || "";
  err.retryable = RETRYABLE_CODES.has(code);
  return err;
};

// Re-check resolved IPs at socket connect time to prevent DNS rebinding
const safeLookup = (hostname, options, callback) => {
  let opts = options;
  let cb = callback;
  if (typeof options === "function") {
    cb = options;
    opts = {};
  }

  const wantAll = Boolean(opts?.all);
  dns.lookup(hostname, { ...opts, all: true }, (err, addresses) => {
    if (err) {
      return cb(tagNetworkError(err));
    }
    if (!addresses || addresses.length === 0) {
      return cb(createFetchError("Could not resolve hostname", false));
    }

    for (const entry of addresses) {
      if (isPrivateIp(entry.address)) {
        return cb(
          createFetchError(
            "Private or internal IP addresses are not allowed",
            false
          )
        );
      }
    }

    if (wantAll) {
      return cb(
        null,
        addresses.map(({ address, family }) => ({ address, family }))
      );
    }
    return cb(null, addresses[0].address, addresses[0].family);
  });
};

const requestOnce = (targetUrl, remainingMs) =>
  new Promise((resolve, reject) => {
    if (remainingMs <= 0) {
      reject(createFetchError("Request timed out", true));
      return;
    }

    const parsed = new URL(targetUrl);
    const transport = parsed.protocol === "https:" ? https : http;
    let settled = false;

    const done = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };

    const req = transport.request(
      parsed,
      {
        method: "GET",
        lookup: safeLookup,
        headers: {
          "User-Agent": "SEORankTrackerBot/1.0",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Encoding": "identity",
        },
      },
      (res) => {
        const statusCode = res.statusCode || 0;

        if (REDIRECT_STATUSES.has(statusCode)) {
          res.resume();
          done(resolve, {
            redirect: true,
            location: res.headers.location || "",
            status: statusCode,
          });
          return;
        }

        const encoding = String(res.headers["content-encoding"] || "")
          .trim()
          .toLowerCase();
        if (encoding && encoding !== "identity") {
          res.destroy();
          req.destroy();
          done(reject, createFetchError("Unsupported content encoding", false));
          return;
        }

        if (statusCode < 200 || statusCode > 299) {
          res.resume();
          const isServerError = statusCode >= 500 && statusCode <= 599;
          done(
            reject,
            createFetchError(
              `Page returned HTTP status ${statusCode}`,
              isServerError
            )
          );
          return;
        }

        const contentType = String(res.headers["content-type"] || "")
          .trim()
          .toLowerCase();
        if (
          !contentType.startsWith("text/html") &&
          !contentType.startsWith("application/xhtml+xml")
        ) {
          res.resume();
          done(
            reject,
            createFetchError("URL did not return an HTML page", false)
          );
          return;
        }

        const chunks = [];
        let totalBytes = 0;

        res.on("data", (chunk) => {
          totalBytes += chunk.length;
          if (totalBytes > MAX_BODY_BYTES) {
            res.destroy();
            req.destroy();
            done(reject, createFetchError("Page is larger than 2 MB", false));
            return;
          }
          chunks.push(chunk);
        });

        res.on("end", () => {
          done(resolve, {
            redirect: false,
            html: Buffer.concat(chunks).toString("utf8"),
            pageSize: totalBytes,
            status: statusCode,
          });
        });

        res.on("error", (err) => {
          done(reject, tagNetworkError(err));
        });
      }
    );

    const timer = setTimeout(() => {
      req.destroy();
      done(reject, createFetchError("Request timed out", true));
    }, remainingMs);

    req.on("error", (err) => {
      done(reject, tagNetworkError(err));
    });

    req.end();
  });

export async function fetchHtml(url) {
  const startTime = Date.now();
  const deadline = startTime + TOTAL_TIMEOUT_MS;
  let currentUrl;
  try {
    currentUrl = await validateUrl(url);
  } catch (err) {
    err.retryable = false;
    throw err;
  }

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const remainingMs = deadline - Date.now();
    const result = await requestOnce(currentUrl, remainingMs);

    if (!result.redirect) {
      return {
        html: result.html,
        finalUrl: currentUrl,
        loadTime: Date.now() - startTime,
        pageSize: result.pageSize,
        status: result.status,
      };
    }

    if (hop === MAX_REDIRECTS) {
      throw createFetchError("Too many redirects", false);
    }

    if (!result.location) {
      throw createFetchError("Redirect missing Location header", false);
    }

    let nextParsed;
    try {
      nextParsed = new URL(result.location, currentUrl);
    } catch {
      throw createFetchError("Invalid redirect URL", false);
    }

    if (nextParsed.protocol !== "http:" && nextParsed.protocol !== "https:") {
      throw createFetchError("Blocked redirect to non-HTTP protocol", false);
    }

    try {
      currentUrl = await validateUrl(nextParsed.toString());
    } catch (err) {
      err.retryable = false;
      throw err;
    }
  }

  throw createFetchError("Too many redirects", false);
}
