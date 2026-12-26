# Wadi Al-Noor — three small businesses on the open agentic web

**An entry for the Cognizant Open Agentic Web Challenge (Devpost, Track 1: agentifying existing websites).**

Small local businesses — a hotel-apartment building, a dental clinic — usually have a
brochure website and a WhatsApp number, and no booking system. This project turns two such
sites into **open agentic websites** that follow the
[Minimum Viable Specification for a Worldwide Agentic Web](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md)
(MVP Profile 0.3), and adds a third site, a **concierge**, whose agent finds and calls the
other two sites' own agent networks to plan a visit — all in the visitor's browser, on the
visitor's own AI key, with the visitor's consent before each site is contacted.

All three sites are **bilingual, English and Arabic, with a real right-to-left layout**, and
each one works without a key too: an "Instant answers" box gives rule-based replies from the
page's own data, so anyone can try it before setting up a model.

> Wadi Al-Noor and its businesses are **fictional**. Names, prices, addresses and phone
> numbers are made up; booking requests are saved only in your browser and nobody calls.

**Live:** https://wadi-concierge.vercel.app/ (concierge), https://wadi-yasmina-suites.vercel.app/ (hotel),
https://wadi-lulu-dental.vercel.app/ (clinic). All three pass the official Stage 1 check; see `DEPLOY.md`.

| Site | Network URL (local) | Agents | What it can do |
| --- | --- | --- | --- |
| **Yasmina Garden Suites** (hotel apartments) | `http://127.0.0.1:8080/yasmina_suites` | `yasmina_assistant` → `yasmina_bookings` | Apartments, prices, house rules, live free dates (14-night calendar), fill the booking form, send a booking request after the visitor confirms |
| **Lulu Dental Clinic** | `http://localhost:8081/lulu_dental` | `lulu_assistant` → `lulu_appointments` | Services, prices, hours, open appointment times, fill the appointment form, send an appointment request after the visitor confirms; never gives medical advice |
| **Wadi Al-Noor Concierge** | `http://[::1]:8083/wadi_concierge` | `concierge_assistant` + the two partner networks | Plans a visit: asks the hotel and the clinic (after a consent card for each), writes a day-by-day plan on its page, and books through each partner's **own window** |

## How it conforms to the spec

| Spec requirement | Where |
| --- | --- |
| Public, CORS-enabled `agent-manifest.json` listing each network with `name`, `front_man`, `hocon`, router metadata and peer policy (§3.3) | `src/<site>/agent-manifest.json`; CORS in the generated `_headers` / `vercel.json` |
| Resolved, data-only network definition in the Neuro SAN HOCON data model, published as JSON (§2, §2.2) | `src/<site>/<network>.hocon` → `dist/<env>/<site>/<network>.network.json` (built with the challenge repo's own `build_network.mjs`) |
| `links.json` peer-link map (§3.3) | `src/<site>/links.json` |
| A runtime that runs the network in the browser (§3) | `src/runtime/` — the challenge repo's reference runtime (nsdeploy-based), copied into every site; one line changed, the default Google AI Studio model (`src/runtime/CHANGES-wadi.md`) |
| An interface for users to talk to the network | The assistant section of each `index.html` (chat, "Agents working for you" panel), mounted by `src/shared/assistant-mount.js` |
| An interface to configure the LLM and key (BYOK, §4) | The runtime's "⚙ AI model settings" panel under each chat; `llm_router.byok_router` in each manifest |
| Grounded capabilities: registered local site actions with name, purpose, JSON Schema, effect and handler (§2.1, §3.1, §6) | `src/<site>/site-actions.js` (wrapping the same page methods the page's own buttons use) |
| The runtime, not the model, owns confirmation of irreversible actions (§3.1, §5) | `effect: "irreversible"` on `request_booking` / `request_appointment`; the bilingual dialog in `src/shared/assistant-mount.js` shows the real details from the site's own check |
| The agent network interacts with the website | `fill_booking_form`, `fill_appointment_form` and `set_trip_plan` change what the visitor sees; requests appear in the page's calendar and "Your requests" list |
| Callable by other agentic websites (§3.2) | Every network has a network URL; `bridge/bridge-actions.js` shares public reads with every site (`"*"`) and a booking/appointment **write window** with the concierge's exact origin only |
| Calls other agentic websites, with consent before each contact (§3.2, §5) | `wadi_concierge.hocon` lists the two partner network URLs; `allowed_peers` + `peer_policy.mode: "closed"`; `link_labels` name each site on the consent card |
| Private context deny-by-default (§2.1, §5) | No `sly_data` crosses a site; the visitor's name and phone are typed in the partner's own window and never pass through an agent |
| Visitor key only to the router (§4) | Reference runtime; checked by the official check (P6) and by `tools/e2e.mjs` |

**Official Stage 1 check:** all three sites **PASS** the challenge's own conformance script
(`conformance/check_site.mjs`, the one judges run) when served locally — see
[Test results](#test-results). The only finding it could not make offline is the single
real-model request (P2), which it skips when no `CONFORMANCE_*` key is set.

## Run it locally

Needs Node.js 22+ and Chrome (for the browser tests). No other dependencies at runtime.

```shell
npm install                      # only playwright-core, for the browser tests
node tools/fetch-agentic-web.mjs # clones the challenge repo into vendor/ (pinned commit)
node tools/build.mjs local       # builds dist/local/{hotel,clinic,concierge} and checks them
node tools/serve.mjs             # serves them with their _headers (CORS, CSP)
```

Then open:

- Concierge: http://[::1]:8083/
- Hotel: http://127.0.0.1:8080/
- Clinic: http://localhost:8081/

The three host names keep each site's storage apart, like three real domains. Each page
works fully without a key (calendar, forms, instant answers). To chat with the agents,
expand **⚙ AI model settings** under a chat and paste a key from a provider that allows
browser calls — hosted [Otari](https://otari.ai) (the default; hackathon registrants get free
credits), OpenRouter (or **Connect with OpenRouter**), OpenAI, Google AI Studio, Groq… — then
**Save and start**. The key stays in your browser and goes only to that provider; on
loopback hosts the runtime also mirrors it into a cookie for that host, so use a key with a
low spending limit, and afterwards use **Delete setup** and close the tab.

Things to try on the concierge:

- *I need an implant consultation and two nights nearby for two people, starting two weeks from today. Plan it.*
- *جاي وادي النور أعمل تنظيف أسنان، ومحتاج شقة لشخصين ليلتين بعد أسبوع من النهارده. رتّبلي الزيارة.*
- Then: *Book the apartment.* — allow the card, press **Open Yasmina Garden Suites**, type a name and phone in the hotel's window.

## Test results

All run on Windows 11 with Node 24 and Chrome 159, one browser at a time.

| Check | Command | Result |
| --- | --- | --- |
| Challenge repo's build validation (parser, validator, manifest, bridge, partner URLs) | `node tools/build.mjs local` and `prod` | 3/3 sites: no errors, no warnings |
| **Official Stage 1 conformance check** (files + page check in headless Chrome, scripted model) | `node tools/conformance.mjs` | **hotel PASS, clinic PASS, concierge PASS** locally (P2 skipped: no key) — reports in `reports/` |
| Official check on the **live** sites (https, Vercel headers and CSP) | `node tools/conformance.mjs --env prod` | **hotel PASS, clinic PASS, concierge PASS**, no warnings (P2 skipped: no key) — `reports/conformance-live-*.txt` |
| Node unit/integration tests (real runtime, scripted model) | `npm test` | 25/25 pass |
| Browser smoke test (boot, CSP, console, EN/AR/mobile screenshots) | `node tools/smoke.mjs` | 3/3 boot with no console errors under the generated CSP (local variant) |
| End-to-end cross-site test (scripted model, everything else real) | `node tools/e2e.mjs` | PASS: concierge → consent cards → hotel + clinic networks run in the concierge page via their bridges → plan on page → booking in the hotel's own window → request appears on the hotel site → Arabic chat + Arabic confirmation dialog on the hotel site; the key never reached a partner site |

With a real model (free Google AI Studio key, `gemini-3.5-flash-lite`,
`node tools/real-model-check.mjs`), the live concierge plan contacted both partners, got their
real answers and wrote a 3-item plan in **3 runs out of 3, in 27–33 s** each (7–8 model
requests); the user's own prompt "Plan a 2-day visit…" took 12 s; a booking through the
hotel's window took 10 s; hotel and clinic questions take about 4 s.

`node tools/e2e.mjs --env prod` passes on the three live sites too. A concierge plan takes 7
model requests (concierge 3, hotel 2, clinic 2), and only **5 in sequence**: the first reply
makes all its calls at once, and the two partner networks then run in parallel. To try a real model
headlessly with a free key (Google AI Studio, Groq, OpenRouter…), see "Try a real model" in
`DEPLOY.md` and `tools/real-model-check.mjs`.

The scripted model in `tools/e2e.mjs` stands in for the AI provider (its replies say
`scripted-test-model`); it never contacts a provider. A real model's wording will differ.

## Project layout

```text
src/
  runtime/            reference browser runtime (Apache-2.0), copied into each site (one change: CHANGES-wadi.md)
  shared/             bilingual helpers, base.css, assistant mount, partner write window
  hotel/              Yasmina Garden Suites: index.html, js/ (data, store, page, instant answers),
                      site-actions.js, site.js, bridge/bridge-actions.js, yasmina_suites.hocon,
                      agent-manifest.json, links.json, theme.css
  clinic/             Lulu Dental Clinic (same layout, lulu_dental.hocon)
  concierge/          Wadi Al-Noor Concierge (wadi_concierge.hocon calls the two partners)
tools/
  build.mjs           builds dist/<env>/<site>, puts in the origins, writes vercel.json + _headers,
                      runs the challenge repo's build_network.mjs and --check
  serve.mjs           local server that applies each site's _headers
  conformance.mjs     runs the official check_site.mjs on the three local sites
  smoke.mjs, e2e.mjs  headless-Chrome tests and screenshots (e2e: --env prod for the live sites)
  real-model-check.mjs  one site with a real model, key from REAL_LLM_KEY or .env.local (never printed);
                      --trace shows which agent called which tool, --book completes partner windows
  record-demo.mjs     the 1920x1080 demo recording with a real model, edited into video/screen.mp4
  fetch-agentic-web.mjs  clones the challenge repo into vendor/
tests/                Node tests (node --test)
sites.config.json     the three origins for "local", "prod" (Vercel) and "cloudflare"
screenshots/          screenshots for the submission
reports/              official conformance reports
```

## Design notes

- **One source of truth per business.** The page's buttons, the assistant's actions, the
  action bridge and the partner write window all call the same store
  (`js/hotel-store.js`, `js/clinic-store.js`), so a rule — a closed Friday, a 21-night
  limit, a fully booked night — behaves the same everywhere. Refusals come back as
  `{ok: false, reason, reasonAr}` in both languages.
- **No invented facts.** Agents read prices, dates and rules through read actions; nothing
  from the catalog is copied into instructions. Each network lists what the site cannot do,
  so the agent declines plainly (airport pickups, deposits, diagnoses…).
- **Separate permissions.** On the hotel and clinic, only a small specialist agent can send
  a request; the front agent hands it every detail in one request.
- **Cross-site bookings without leaking details.** The concierge's agent never sees the
  visitor's name or phone: the partner opens its own window on its own origin, shows the
  stay and the price, takes the details there, and returns only a request code.
- **Arabic and English everywhere.** Every text is in the markup in both languages; the
  switch flips `lang`/`dir` without a reload, so the chat keeps its messages. Chat bubbles use
  `unicode-bidi: plaintext`, so an Arabic answer reads right-to-left even on the English page.
- **Zero cost.** Static files only; no server, no paid API. The visitor (or judge) brings the
  key; the site never pays for or sees model calls.

## Speed: fitting a multi-site message in 90 seconds

The runtime gives each visitor message 90 seconds, partner networks included. A thinking
model on a free tier can spend that on a two-partner plan, so:

- **Fewer steps in sequence.** The page adds today's date to the front agent's prompt (one
  line, `src/shared/assistant-mount.js`), so no read is needed just to learn the date. The
  concierge makes all its first calls in one reply (its plan read and both partners), which
  the runtime runs in parallel. Partner front agents answer another site's question with one
  read: `check_availability` and `find_open_slots` return the prices, terms and link an
  answer needs. The booking specialists send the request at once (the site checks it) instead
  of checking first. `max_steps` is 8.
- **Reads and bookings kept apart.** A partner's front agent has only read tools; the
  booking window (`book_stay`, `book_appointment`) belongs to the bookings agent, which acts
  only on a request that starts with "Book:". In the first real test the hotel's front agent
  answered a plain availability question by opening its booking window; now it cannot.
- **No chat forms (CRUSE).** With forms on, the model sometimes drew a form to collect
  details instead of acting, and a partner's forms are never shown to the calling site's
  visitor anyway. All three networks now answer in Markdown (tables for options); the
  build's only warning is that CRUSE is off.
- **A faster default for free Gemini keys.** A Google AI Studio key now defaults to
  `gemini-3.5-flash-lite` (Google's fastest stable Flash-Lite) instead of `gemini-3.8-flash`.
- **A useful message if time still runs out.** The chat adds a tip in English and Arabic:
  set the model to `gemini-3.5-flash-lite`, or use a free Groq key (fastest).

## Known limits

- Requests are saved in the visitor's browser (localStorage); a real business would send
  them to its own server or WhatsApp. Availability is a fixed demo pattern plus the
  requests made in that browser; the partner bridge runs in a storage-partitioned frame, so
  it sees the demo pattern only.
- In the reference runtime, actions marked `write` (filling a form, writing the plan) run
  without a dialog; only `irreversible` ones ask first. The spec asks for a preview of writes
  too; these writes only change what the visitor sees and can redo.
- Partner calls are limited by the runtime to 4 per message, 1 per partner and 90 seconds.
  The networks are tuned for that (see "Speed" below); a slow model can still run out of
  time, and the chat then suggests a faster one.
- The LLM provider must allow browser (CORS) calls.

## License

MIT (see `LICENSE`). The runtime in `src/runtime/` and the adapted template code are from
[cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) under the
Apache License 2.0 (see `NOTICE`).
