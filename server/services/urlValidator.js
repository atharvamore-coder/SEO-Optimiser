import dns from "node:dns";
import net from "node:net";
import ipaddr from "ipaddr.js";

const BLOCKED_IPV4_RANGES = new Set([
  "unspecified",
  "broadcast",
  "multicast",
  "linkLocal",
  "loopback",
  "carrierGradeNat",
  "private",
  "reserved",
]);

const BLOCKED_IPV6_RANGES = new Set([
  "unspecified",
  "linkLocal",
  "multicast",
  "loopback",
  "uniqueLocal",
  "reserved",
  "discard",
  "benchmarking",
  "amt",
]);

const stripBracketsAndZone = (rawIp) =>
  String(rawIp).trim().replace(/^\[|\]$/g, "").split("%")[0];

export function isPrivateIp(ip) {
  try {
    const cleaned = stripBracketsAndZone(ip);
    let parsed = ipaddr.parse(cleaned);

    // Unwrap IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1) before range check
    if (parsed.kind() === "ipv6" && parsed.isIPv4MappedAddress()) {
      parsed = parsed.toIPv4Address();
    }

    const range = parsed.range();
    if (parsed.kind() === "ipv4") {
      return BLOCKED_IPV4_RANGES.has(range) || range !== "unicast";
    }
    return BLOCKED_IPV6_RANGES.has(range) || range !== "unicast";
  } catch {
    return true;
  }
}

const isBlockedHostname = (hostname) => {
  const normalized = stripBracketsAndZone(hostname).toLowerCase().replace(/\.+$/, "");
  return (
    normalized === "localhost" ||
    normalized.endsWith(".localhost") ||
    normalized.endsWith(".local") ||
    normalized.endsWith(".internal")
  );
};

export async function validateUrl(raw) {
  if (typeof raw !== "string" || !raw.trim()) {
    throw new Error("Please enter a valid URL");
  }

  let candidate = raw.trim();
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error("Invalid URL format");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http and https URLs are allowed");
  }

  if (parsed.username || parsed.password) {
    throw new Error("URLs containing credentials are not allowed");
  }

  if (parsed.port && parsed.port !== "80" && parsed.port !== "443") {
    throw new Error("Only ports 80 and 443 are allowed");
  }

  if (!parsed.hostname) {
    throw new Error("URL must include a hostname");
  }

  if (isBlockedHostname(parsed.hostname)) {
    throw new Error("Local or internal hostnames are not allowed");
  }

  const host = stripBracketsAndZone(parsed.hostname);
  if (net.isIP(host) !== 0) {
    if (isPrivateIp(host)) {
      throw new Error("Private or internal IP addresses are not allowed");
    }
    return parsed.toString();
  }

  let records;
  try {
    records = await dns.promises.lookup(host, { all: true });
  } catch {
    throw new Error("Could not resolve domain name");
  }

  if (!records || records.length === 0) {
    throw new Error("Could not resolve domain name");
  }

  for (const record of records) {
    if (isPrivateIp(record.address)) {
      throw new Error("Domain resolves to a private or internal IP address");
    }
  }

  return parsed.toString();
}
