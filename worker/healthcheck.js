import fs from "node:fs";

const HEARTBEAT_FILE = "/tmp/worker-heartbeat";
const MAX_AGE_MS = 30_000;

try {
  const raw = fs.readFileSync(HEARTBEAT_FILE, "utf8").trim();
  const timestamp = Number.parseInt(raw, 10);
  if (!Number.isFinite(timestamp)) {
    process.exit(1);
  }
  const ageMs = Date.now() - timestamp;
  process.exit(ageMs >= 0 && ageMs <= MAX_AGE_MS ? 0 : 1);
} catch {
  process.exit(1);
}
