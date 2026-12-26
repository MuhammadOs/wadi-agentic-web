// Fetches the challenge's spec repository into vendor/agentic-web, at the commit this
// project was built and checked against. tools/build.mjs uses its agentify-website skill
// (build_network.mjs) and tools/conformance.mjs its Stage 1 check (check_site.mjs).
//
//   node tools/fetch-agentic-web.mjs            # the pinned commit
//   node tools/fetch-agentic-web.mjs --latest   # the newest main, to re-check before submitting
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = "https://github.com/cognizant-ai-labs/agentic-web.git";
const PINNED = "3655714f0182f834c561b78ba012a9c604b569c1";
const target = path.join(ROOT, "vendor", "agentic-web");
const latest = process.argv.includes("--latest");

/**
 * Run git and stop on failure.
 *
 * :param args: The git arguments.
 * :param cwd: The folder to run in.
 */
function git(args, cwd = ROOT) {
  const result = spawnSync("git", args, { cwd, stdio: "inherit" });
  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

if (!existsSync(target)) {
  git(["clone", REPO, target]);
} else {
  git(["fetch", "origin"], target);
}
git(["checkout", latest ? "origin/main" : PINNED], target);
console.log(`vendor/agentic-web is at ${latest ? "the latest main" : PINNED}.`);
