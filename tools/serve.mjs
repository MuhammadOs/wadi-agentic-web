// Serves the three built sites on this computer, with the headers in each site's
// _headers file, as Cloudflare Pages or Netlify would send them (CORS on the public agent
// files, the page's Content-Security-Policy). Three host names keep their storage apart:
//
//   node tools/serve.mjs            # dist/local: hotel http://127.0.0.1:8080,
//                                   # clinic http://localhost:8081, concierge http://[::1]:8083
//   node tools/serve.mjs --log      # also print one line per request
//
// It binds only to loopback addresses, so nothing on the local network can reach it.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".hocon": "text/plain; charset=utf-8",
};

/**
 * One static site with its _headers rules.
 */
export class StaticSite {
  /**
   * :param folder: The built site's folder.
   */
  constructor(folder) {
    this.folder = folder;
    this.rules = [];
  }

  /**
   * Read the site's _headers file.
   */
  async loadHeaders() {
    let text = "";
    try {
      text = await readFile(path.join(this.folder, "_headers"), "utf8");
    } catch {
      return;
    }
    let current = null;
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim() || line.trim().startsWith("#")) {
        continue;
      }
      if (!/^\s/.test(line)) {
        current = { path: line.trim(), headers: [] };
        this.rules.push(current);
      } else if (current) {
        const index = line.indexOf(":");
        current.headers.push([line.slice(0, index).trim(), line.slice(index + 1).trim()]);
      }
    }
  }

  /**
   * The headers the rules give a path.
   *
   * :param urlPath: The request path.
   * :return: [name, value] pairs.
   */
  headersFor(urlPath) {
    const headers = [];
    for (const rule of this.rules) {
      const pattern = new RegExp(`^${rule.path.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`);
      if (pattern.test(urlPath)) {
        headers.push(...rule.headers);
      }
    }
    return headers;
  }

  /**
   * Answer one request.
   *
   * :param request: The request.
   * :param response: The response.
   * :param log: True to print the request.
   */
  async handle(request, response, log) {
    const url = new URL(request.url, "http://localhost");
    let urlPath = decodeURIComponent(url.pathname);
    let file = path.join(this.folder, urlPath);
    if (!file.startsWith(this.folder)) {
      response.writeHead(403).end();
      return;
    }
    try {
      if ((await stat(file)).isDirectory()) {
        file = path.join(file, "index.html");
      }
      const body = await readFile(file);
      const headers = { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" };
      for (const [name, value] of this.headersFor(urlPath)) {
        headers[name] = value;
      }
      if (request.method === "OPTIONS") {
        response.writeHead(204, headers).end();
      } else {
        response.writeHead(200, headers).end(request.method === "HEAD" ? undefined : body);
      }
      if (log) {
        console.log(`${request.headers.host} ${request.method} ${urlPath} 200 origin=${request.headers.origin || "-"} auth=${request.headers.authorization ? "yes" : "no"}`);
      }
    } catch {
      response.writeHead(404, { "Content-Type": "text/plain" }).end("Not found");
      if (log) {
        console.log(`${request.headers.host} ${request.method} ${urlPath} 404`);
      }
    }
  }
}

/**
 * Start the three servers for an environment's local origins.
 *
 * :param env: The dist folder, "local" by default.
 * :param log: True to print requests.
 * :return: The servers.
 */
export async function serveAll(env = "local", log = false) {
  const config = JSON.parse(await readFile(path.join(ROOT, "sites.config.json"), "utf8"));
  const servers = [];
  for (const [id, origin] of Object.entries(config.envs[env])) {
    const url = new URL(origin);
    const site = new StaticSite(path.join(ROOT, "dist", env, id));
    await site.loadHeaders();
    // "localhost" may resolve to either loopback address, so listen on both.
    const hosts = url.hostname === "localhost" ? ["127.0.0.1", "::1"] : [url.hostname.replace(/^\[|\]$/g, "")];
    for (const host of hosts) {
      const server = createServer((request, response) => site.handle(request, response, log));
      await new Promise((resolve, reject) => server.once("error", reject).listen(Number(url.port), host, resolve));
      servers.push(server);
    }
    console.log(`${id}: ${origin}/`);
  }
  return servers;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await serveAll("local", process.argv.includes("--log"));
  console.log("Serving. Press Ctrl+C to stop.");
}
