import fs from "node:fs";
import { UnrecoverableError, Worker } from "bullmq";
import mongoose from "mongoose";
import { connectDB } from "./config/db.js";
import { createRedisConnection, QUEUE_NAME } from "./config/queue.js";
import Analysis from "./models/Analysis.js";
import { runAnalysis } from "./services/analysisRunner.js";

const HEARTBEAT_FILE = "/tmp/worker-heartbeat";
const HEARTBEAT_INTERVAL_MS = 10_000;

const writeHeartbeat = () => {
  try {
    fs.writeFileSync(HEARTBEAT_FILE, String(Date.now()), "utf8");
  } catch (err) {
    console.error("Failed to write heartbeat:", err.message);
  }
};

const markFailed = async (analysisId) => {
  try {
    await Analysis.findByIdAndUpdate(analysisId, {
      $set: {
        status: "failed",
        error: "Analysis failed due to an internal error",
      },
    });
  } catch (saveErr) {
    console.error("Failed to update analysis failure state:", analysisId, saveErr);
  }
};

const start = async () => {
  await connectDB();
  const connection = createRedisConnection();

  writeHeartbeat();
  const heartbeatTimer = setInterval(writeHeartbeat, HEARTBEAT_INTERVAL_MS);

  const worker = new Worker(
    QUEUE_NAME,
    async (job) => {
      const { analysisId } = job.data || {};
      try {
        await runAnalysis(analysisId);
      } catch (err) {
        console.error("Worker job failed:", analysisId, err);
        const attempts = job.opts?.attempts ?? 1;
        const isFinalAttempt = job.attemptsMade + 1 >= attempts;

        if (err?.retryable !== true) {
          await markFailed(analysisId);
          throw new UnrecoverableError(
            err?.message || "Non-retryable analysis error"
          );
        }

        if (isFinalAttempt) {
          await markFailed(analysisId);
        }
        throw err;
      }
    },
    {
      connection,
      concurrency: 2,
    }
  );

  worker.on("error", (err) => {
    console.error("Worker error:", err.message);
  });

  worker.on("failed", (job, err) => {
    console.error(
      `Job ${job?.id ?? "unknown"} failed (attempt ${job?.attemptsMade ?? 0}):`,
      err?.message || err
    );
  });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}, shutting down worker...`);
    clearInterval(heartbeatTimer);

    try {
      await worker.close();
      await mongoose.connection.close();
      process.exit(0);
    } catch (err) {
      console.error("Error during shutdown:", err);
      process.exit(1);
    }
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));

  console.log(`Worker listening on queue "${QUEUE_NAME}"`);
};

start().catch((err) => {
  console.error("Worker failed to start:", err.message);
  process.exit(1);
});
