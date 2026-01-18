import express from "express";
import fs from "fs";
import path from "path";

const app = express();
const PORT = process.env.PORT || 3000;

const LOG_DIR = "/data";
const LOG_FILE = path.join(LOG_DIR, "events.log");

function log(line, req = null) {
  const meta = req
    ? ` ip=${req.ip} ua="${req.get("user-agent")}" host="${req.get("host")}"`
    : "";
  const msg = `[${new Date().toISOString()}] ${line}${meta}\n`;
  fs.mkdirSync(LOG_DIR, { recursive: true });
  fs.appendFileSync(LOG_FILE, msg);
  console.log(msg.trim());
}

// A reproducible “intermittent” bug trigger: fails 1 out of every N requests per client header value
function shouldFail(req) {
  const key = req.get("x-repro-key") || "default";
  const n = Number(process.env.FAIL_EVERY_N || 3); // every 3rd request fails
  const counterFile = path.join(LOG_DIR, `counter-${key}.txt`);

  let count = 0;
  try {
    count = Number(fs.readFileSync(counterFile, "utf8")) || 0;
  } catch {}
  count += 1;
  fs.writeFileSync(counterFile, String(count));

  return count % n === 0;
}

app.get("/", (req, res) => {
  log("GET /", req);
  res.type("html").send(`
    <h1>Support Repro Box</h1>
    <p>Try <code>/bug</code> (set header <code>x-repro-key</code> to keep it consistent).</p>
    <p>Try <code>/logs</code> to view recent events.</p>
  `);
});

app.get("/health", (req, res) => {
  log("GET /health", req);
  res.json({ ok: true, time: new Date().toISOString() });
});

app.get("/bug", (req, res) => {
  const key = req.get("x-repro-key") || "default";
  const fail = shouldFail(req);

  log(`GET /bug key=${key} fail=${fail}`, req);

  if (fail) {
    return res.status(500).json({
      error: "Intermittent failure",
      hint: "This fails every Nth request per x-repro-key. Check /logs.",
    });
  }

  res.json({ ok: true, message: "Request succeeded", key });
});

app.get("/logs", (req, res) => {
  log("GET /logs", req);
  let content = "";
  try {
    content = fs.readFileSync(LOG_FILE, "utf8");
  } catch {}
  const lines = content.trim().split("\n").filter(Boolean);
  const tail = lines.slice(-200).join("\n");
  res.type("text").send(tail || "(no logs yet)");
});

app.listen(PORT, "0.0.0.0", () => {
  log(`App listening on 0.0.0.0:${PORT}`);
});
