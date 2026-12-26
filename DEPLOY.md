# Deploying the three sites

The sites are static files. Each one needs **its own origin** (its own host name), so the
concierge's calls to the hotel and the clinic are real cross-site calls with consent cards.
Everything below fits free plans, and no key or secret is needed anywhere in this repository.

## Live status (Vercel, account `muhammados`, scope `muhammados-projects`)

| Site | Vercel project | Address | Status |
| --- | --- | --- | --- |
| Hotel | `wadi-yasmina-suites` | https://wadi-yasmina-suites.vercel.app/ | **Live.** Official check: PASS (`reports/conformance-live-hotel.txt`) |
| Clinic | `wadi-lulu-dental` | https://wadi-lulu-dental.vercel.app/ | **Live.** Official check: PASS (`reports/conformance-live-clinic.txt`) |
| Concierge | `wadi-concierge` | https://wadi-concierge.vercel.app/ | **Live.** Official check: PASS (`reports/conformance-live-concierge.txt`); live cross-site e2e: PASS |

The hotel build already names the two planned addresses (its "Around us" links and the
footer); those links answer 404 until the other two are deployed. Both subdomains were
unclaimed on 26 Dec 2026.

## 1. Addresses

`sites.config.json` holds three sets of origins:

- `local` — this computer (`node tools/serve.mjs`);
- `prod` — the live Vercel projects above;
- `cloudflare` — an alternative for Cloudflare Pages (`*.pages.dev`).

Each site names the others (partner URLs, `allowed_peers`, `link_labels`, the hotel's and
clinic's write-window callers, page links), so the addresses must be right **before** you
build. If a host gives a project another address (for example a suffix because a name is
taken), put the real address in the config, rebuild, and redeploy all three.

## 2. Build

```shell
node tools/fetch-agentic-web.mjs    # once, if vendor/agentic-web is missing
node tools/build.mjs prod           # or: node tools/build.mjs cloudflare
```

Each `dist/<env>/<site>/` folder gets the page, its scripts, `runtime/`, the agent files
(`agent-manifest.json`, `<network>.network.json`, `links.json`, `agent-mcp.json`,
`.well-known/nsdeploy*.json`, `bridge/`) and two equivalent header files:

- `vercel.json` (Vercel): `cleanUrls: false` and `trailingSlash: false`, so every path the
  spec, the runtime and the checker request — `agent-manifest.json`, the network file,
  `bridge/action-bridge.html`, `bridge/agent-manifest.json`, `.well-known/*` — is served as
  written, with no redirect; CORS on the agent files; the page's Content-Security-Policy; the
  sandbox-worker policy. (Vercel also adds `Access-Control-Allow-Origin: *` to every static
  file by itself.) `bridge/action-bridge` without `.html` answers 404; nothing requests it.
- `_headers` (Cloudflare Pages, Netlify): the same rules.

The build must end with "all checks passed" (the challenge repo's `build_network.mjs --check`).

## 3a. Vercel (used for the live sites)

Logged in with the Vercel CLI (`npx vercel whoami`), from the project folder:

```shell
npx vercel deploy dist/prod/hotel --prod --yes --project wadi-yasmina-suites --create-if-missing
npx vercel deploy dist/prod/clinic --prod --yes --project wadi-lulu-dental --create-if-missing
npx vercel deploy dist/prod/concierge --prod --yes --project wadi-concierge --create-if-missing
```

Each command prints `Production URL: https://<project>.vercel.app`. If that differs from
`sites.config.json`, update the config, run `node tools/build.mjs prod` again and redeploy
all three. Production `*.vercel.app` addresses are public (Deployment Protection covers
preview URLs only); check that `https://<project>.vercel.app/agent-manifest.json` answers 200
without signing in. No custom domain is needed.

## 3b. Cloudflare Pages (alternative)

```shell
node tools/build.mjs cloudflare
npx wrangler login
npx wrangler pages project create yasmina-suites --production-branch main
npx wrangler pages deploy dist/cloudflare/hotel --project-name yasmina-suites --branch main
# … the same for lulu-dental (dist/cloudflare/clinic) and wadi-concierge (dist/cloudflare/concierge)
```

Netlify reads the same `_headers`. GitHub Pages needs three separate repositories (one origin
each) and ignores `_headers`, so the page has no CSP there.

## 4. Check the live sites with the judges' script

```shell
cd vendor/agentic-web
node conformance/check_site.mjs https://wadi-concierge.vercel.app/
node conformance/check_site.mjs https://wadi-yasmina-suites.vercel.app/
node conformance/check_site.mjs https://wadi-lulu-dental.vercel.app/
```

Or all three at once, saving `reports/conformance-live-<site>.txt`:
`node tools/conformance.mjs --env prod`.

Each must end with `Result: PASS`. Without a key, the check skips its one real model
request (P2). That request goes to the provider the manifest names, hosted **Otari**, so only
`CONFORMANCE_OTARI_API_KEY` makes it run (a Gemini or Groq key is not used by the check):

```shell
CONFORMANCE_OTARI_API_KEY=<your Otari key> node conformance/check_site.mjs https://wadi-concierge.vercel.app/
```

(PowerShell: `$env:CONFORMANCE_OTARI_API_KEY="<key>"; node conformance/check_site.mjs …`.)
Pull the latest challenge repo before the final check (`node tools/fetch-agentic-web.mjs --latest`):
the organisers say it changes often.

The scripted end-to-end test also runs against the live sites:

```shell
node tools/e2e.mjs --env prod                 # needs all three deployed
node tools/e2e.mjs --env prod --only hotel    # the hotel's own page only
```

## 5. Try a real model (free options)

The "⚙ AI model settings" panel recognises a pasted key by its prefix and fills in the
provider and model itself:

| Provider | Free? | Get a key | Model it fills in |
| --- | --- | --- | --- |
| Google AI Studio (Gemini) | Free tier | https://aistudio.google.com/apikey | `models/gemini-3.5-flash-lite` (this project's default; was `gemini-3.8-flash`) |
| Groq | Free tier | https://console.groq.com/keys | `openai/gpt-oss-120b` |
| OpenRouter | Free `:free` models (20/min, 50/day without credits); **Connect with OpenRouter** button, nothing to paste | https://openrouter.ai/settings/keys | `google/gemma-4-31b-it:free` |
| Hosted Otari (the sites' default) | Free credits for the first 100 hackathon registrants | https://otari.ai (or **Connect with Otari**) | `alibaba/qwen3.8-flash` |
| OpenAI, Anthropic | Paid | platform.openai.com / console.anthropic.com | `gpt-5.5` / `claude-sonnet-4-6` |

Paste the key into **API key** under ⚙ AI model settings and press **Save and start**. To run
the same thing headlessly (it never books anything and never prints the key):

```shell
REAL_LLM_KEY=<key> node tools/real-model-check.mjs --site concierge     # or hotel, clinic; --env local
```

Or put the key in `.env.local` in the project root (gitignored), one line:
`REAL_LLM_KEY=<key>`, and run `node tools/real-model-check.mjs --site concierge --env local`.
`--list-models` prints the provider's Flash/Lite models for the key; `--model <id>` tries
another model. Each turn's time is printed; a turn that runs out of time fails the run.

Use a key with a spending limit, and delete the saved setup in the panel afterwards.

## 6. Publish the source

The challenge requires everything to be open source: create a **public** GitHub repository
and push this folder (`dist/`, `vendor/` and `node_modules/` are ignored). Optionally add the
sites to `docs/agentic_websites.md` in cognizant-ai-labs/agentic-web by pull request, and to
the NANDA Index — both publish your sites, so do it only when you want them listed.

## Rollback

Vercel: Project → Deployments → … → Promote an older deployment (or `npx vercel rollback`).
Cloudflare: Deployments → … → Rollback.
