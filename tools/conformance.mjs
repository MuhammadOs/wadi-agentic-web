// Runs the challenge's own Stage 1 conformance check (vendor/agentic-web/conformance/
// check_site.mjs, the script judges run) on the sites served from dist/local, one site
// at a time, and saves each report in reports/.
//
//   node tools/conformance.mjs [hotel|clinic|concierge ...] [--chrome <path>]
//   node tools/conformance.mjs --env prod [site ...]   # the live https sites
//
// No model key is needed: without one the check skips its single real model request and
// can still PASS. To include it, set a CONFORMANCE_* key variable (see the check's README).
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { serveAll } from "./serve.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHECK = path.join(ROOT, "vendor", "agentic-web", "conformance", "check_site.mjs");
const args = process.argv.slice(2);
const chromeFlag = args.indexOf("--chrome");
const chrome = chromeFlag >= 0 ? args.splice(chromeFlag, 2)[1] : (process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe");
const envFlag = args.indexOf("--env");
const env = envFlag >= 0 ? args.splice(envFlag, 2)[1] : "local";
const config = JSON.parse(await readFile(path.join(ROOT, "sites.config.json"), "utf8"));
const wanted = args.length ? args : Object.keys(config.sites);

await mkdir(path.join(ROOT, "reports"), { recursive: true });
const servers = env === "local" ? await serveAll("local") : [];
const results = {};
try {
  for (const id of wanted) {
    const url = `${config.envs[env][id]}/`;
    const extra = env === "local" ? ["--local-site"] : [];
    console.log(`\n### ${id}: node conformance/check_site.mjs ${url} ${extra.join(" ")}`);
    const output = await new Promise((resolve) => {
      let text = "";
      const child = spawn(process.execPath, [CHECK, url, ...extra, "--chrome", chrome], { cwd: path.join(ROOT, "vendor", "agentic-web") });
      child.stdout.on("data", (chunk) => { text += chunk; process.stdout.write(chunk); });
      child.stderr.on("data", (chunk) => { text += chunk; process.stderr.write(chunk); });
      child.on("close", (code) => resolve({ text: text, code: code }));
    });
    await writeFile(path.join(ROOT, "reports", env === "local" ? `conformance-${id}.txt` : `conformance-live-${id}.txt`), output.text);
    const line = output.text.split("\n").filter((entry) => entry.startsWith("Result:")).pop() || `exit ${output.code}`;
    results[id] = line;
  }
} finally {
  for (const server of servers) {
    server.close();
  }
}
console.log("\n=== Summary");
for (const [id, line] of Object.entries(results)) {
  console.log(`${id}: ${line}`);
}
