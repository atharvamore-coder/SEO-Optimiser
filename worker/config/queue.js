export const QUEUE_NAME = "analysis";

export function createRedisConnection() {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    throw new Error("REDIS_URL environment variable is missing");
  }

  let parsed;
  try {
    parsed = new URL(redisUrl);
  } catch {
    throw new Error("REDIS_URL is not a valid URL");
  }

  const connection = {
    host: parsed.hostname,
    port: parsed.port ? Number.parseInt(parsed.port, 10) : 6379,
    maxRetriesPerRequest: null,
  };

  if (parsed.username) {
    connection.username = decodeURIComponent(parsed.username);
  }
  if (parsed.password) {
    connection.password = decodeURIComponent(parsed.password);
  }
  if (parsed.pathname && parsed.pathname.length > 1) {
    const db = Number.parseInt(parsed.pathname.slice(1), 10);
    if (!Number.isNaN(db)) {
      connection.db = db;
    }
  }
  if (parsed.protocol === "rediss:") {
    connection.tls = {};
  }

  return connection;
}
