import { Queue } from "bullmq";

export const QUEUE_NAME = "analysis";
const ENQUEUE_TIMEOUT_MS = 5000;

let queueInstance = null;

const buildConnection = () => {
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
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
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
};

const getQueue = () => {
  if (!queueInstance) {
    queueInstance = new Queue(QUEUE_NAME, {
      connection: buildConnection(),
    });
  }
  return queueInstance;
};

export async function enqueueAnalysis(analysisId) {
  const queue = getQueue();
  const id = String(analysisId);

  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error("Timed out waiting for analysis queue"));
    }, ENQUEUE_TIMEOUT_MS);
  });

  try {
    await Promise.race([
      queue.add(
        "analyze",
        { analysisId: id },
        {
          jobId: id,
          attempts: 2,
          backoff: {
            type: "exponential",
            delay: 5000,
          },
          removeOnComplete: { count: 100 },
          removeOnFail: { count: 200 },
        }
      ),
      timeoutPromise,
    ]);
  } finally {
    clearTimeout(timer);
  }
}
