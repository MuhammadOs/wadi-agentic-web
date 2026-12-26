// Builds the three static sites into dist/<env>/<site>/.
//
//   node tools/build.mjs local     # origins on this computer (default)
//   node tools/build.mjs prod      # origins from sites.config.json "prod"
//
// For each site it copies src/<site>, src/shared and the reference runtime (src/runtime,
// unchanged), puts the real origins in place of the __*_ORIGIN__ tokens, writes the
// host headers file (_headers, for Cloudflare Pages and Netlify), then runs the
// agentify-website skill's build_network.mjs, which writes <network>.network.json, the
// action bridge and the discovery files, and checks them (vendor/agentic-web).
import { spawnSync } from "node:child_process";
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKILL = path.join(ROOT, "vendor", "agentic-web", "skills", "agentify-website");
const TEXT = new Set([".html", ".js", ".mjs", ".json", ".hocon", ".css", ".svg", ".txt"]);

/**
 * Builds every site for one environment.
 */
class SiteBuilder {
  /**
   * :param env: "local" or "prod".
   * :param config: The parsed sites.config.json.
   */
  constructor(env, config) {
    this.env = env;
    this.config = config;
    this.origins = config.envs[env];
    if (!this.origins) {
      throw new Error(`No "${env}" in sites.config.json envs.`);
    }
  }

  /**
   * Build all three sites, then check them with the skill's build script.
   *
   * :return: True when every build and check passed.
   */
  async buildAll() {
    let ok = true;
    for (const [id, site] of Object.entries(this.config.sites)) {
      ok = (await this.buildSite(id, site)) && ok;
    }
    return ok;
  }

  /**
   * Build one site.
   *
   * :param id: "hotel", "clinic" or "concierge".
   * :param site: Its folder, network name and token.
   * :return: True when the skill's build and check passed.
   */
  async buildSite(id, site) {
    const out = path.join(ROOT, "dist", this.env, id);
    await rm(out, { recursive: true, force: true });
    await mkdir(out, { recursive: true });
    await cp(path.join(ROOT, "src", site.folder), out, { recursive: true });
    await cp(path.join(ROOT, "src", "shared"), path.join(out, "shared"), { recursive: true });
    await cp(path.join(ROOT, "src", "runtime"), path.join(out, "runtime"), { recursive: true });
    await this.substitute(out, out);
    const rules = this.headers(site.network);
    await writeFile(path.join(out, "_headers"), SiteBuilder.headersFile(rules));
    await writeFile(path.join(out, "vercel.json"), SiteBuilder.vercelFile(rules));
    console.log(`\n=== ${id}: ${this.origins[id]}/${site.network} -> ${path.relative(ROOT, out)}`);
    const args = [path.join(SKILL, "scripts", "build_network.mjs"), path.join(out, `${site.network}.hocon`), "--manifest", path.join(out, "agent-manifest.json")];
    const build = spawnSync(process.execPath, args, { encoding: "utf8" });
    process.stdout.write(build.stdout);
    process.stderr.write(build.stderr);
    const check = spawnSync(process.execPath, [...args, "--check"], { encoding: "utf8" });
    const lines = check.stdout.split("\n").filter((line) => /^(ERROR|WARNING|OK)/.test(line));
    console.log(`--- ${id} check (exit ${check.status}):\n${lines.join("\n")}`);
    return build.status === 0 && check.status === 0;
  }

  /**
   * Replace the origin tokens in every text file under a folder, except the runtime,
   * which is copied unchanged.
   *
   * :param folder: The folder.
   * :param out: The site's output folder.
   */
  async substitute(folder, out) {
    for (const entry of await readdir(folder)) {
      const full = path.join(folder, entry);
      if (full === path.join(out, "runtime")) {
        continue;
      }
      if ((await stat(full)).isDirectory()) {
        await this.substitute(full, out);
      } else if (TEXT.has(path.extname(entry))) {
        const text = await readFile(full, "utf8");
        let changed = text;
        for (const [id, site] of Object.entries(this.config.sites)) {
          changed = changed.split(site.token).join(this.origins[id]);
        }
        if (changed !== text) {
          await writeFile(full, changed);
        }
      }
    }
  }

  /**
   * The host headers: CORS on the public agent files, a strict policy for the sandbox
   * worker, and a Content-Security-Policy for the page.
   *
   * :param network: The site's network name.
   * :return: [path, [[name, value]]] rules.
   */
  headers(network) {
    const cors = ["/agent-manifest.json", `/${network}.network.json`, `/${network}.hocon`, "/links.json", "/agent-mcp.json", "/.well-known/nsdeploy.json", "/.well-known/nsdeploy-agent.json"];
    // CSP has no syntax for an IPv6 address, so a local [::1] origin becomes any host on
    // that port. Production origins are https host names.
    const source = (origin) => {
      const url = new URL(origin);
      return url.hostname.startsWith("[") ? `${url.protocol}//*:${url.port}` : origin;
    };
    const others = Object.values(this.origins).filter((origin) => !origin.startsWith("https://")).map(source).join(" ");
    const sites = Object.values(this.origins).map(source).join(" ");
    const csp = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https:",
      "font-src 'self'",
      `connect-src 'self' https: ${others}`.trim(),
      `frame-src 'self' ${sites}`,
      "worker-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; ");
    const rules = [];
    for (const file of cors) {
      rules.push([file, [["Access-Control-Allow-Origin", "*"]]]);
    }
    rules.push(["/runtime/sandbox-worker.js", [["Content-Security-Policy", "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'"]]]);
    for (const page of ["/", "/index.html"]) {
      rules.push([page, [["Content-Security-Policy", csp], ["Referrer-Policy", "strict-origin-when-cross-origin"], ["X-Content-Type-Options", "nosniff"]]]);
    }
    return rules;
  }

  /**
   * The headers as a _headers file, for Cloudflare Pages and Netlify.
   *
   * :param rules: From headers().
   * :return: The file's text.
   */
  static headersFile(rules) {
    let text = "# Headers for Cloudflare Pages and Netlify. Written by tools/build.mjs.\n";
    for (const [file, headers] of rules) {
      text += `${file}\n${headers.map(([name, value]) => `  ${name}: ${value}\n`).join("")}`;
    }
    return text;
  }

  /**
   * The same headers as a vercel.json, for Vercel.
   *
   * :param rules: From headers().
   * :return: The file's text.
   */
  static vercelFile(rules) {
    return `${JSON.stringify({
      cleanUrls: false,
      trailingSlash: false,
      headers: rules.map(([file, headers]) => ({ source: file, headers: headers.map(([key, value]) => ({ key, value })) })),
    }, null, 2)}\n`;
  }
}

const env = process.argv[2] || "local";
const config = JSON.parse(await readFile(path.join(ROOT, "sites.config.json"), "utf8"));
const ok = await new SiteBuilder(env, config).buildAll();
console.log(ok ? `\nBuilt dist/${env}/ (all checks passed).` : `\nBuilt dist/${env}/ with errors (see above).`);
process.exit(ok ? 0 : 1);
