# Devpost submission kit

Everything to paste into the Devpost form, the 2-minute video script and the screenshot list.
The site links are the Vercel addresses in `sites.config.json` (`prod`); see `DEPLOY.md` for which are live. Replace the remaining `<...>` links.

---

## Project name

**Wadi Al-Noor: small businesses on the open agentic web**

## Tagline / elevator pitch (under 200 characters)

A hotel and a dental clinic publish their own AI agents; a concierge site calls both — in
your browser, on your key, after you allow each site. Bilingual Arabic/English.

## Links ("Try it out")

- Concierge (main entry): https://wadi-concierge.vercel.app/
- Hotel apartments: https://wadi-yasmina-suites.vercel.app/ *(live)*
- Dental clinic: https://wadi-lulu-dental.vercel.app/
- Source code (MIT): `<https://github.com/<your-account>/<repo>>`
- Demo video: `<YouTube link>`

Put the concierge URL in the main "site URL" field: the judges' batch checks the first site
URL it finds in the submission.

## Built with

HTML, CSS, JavaScript (ES modules, no framework), JSON / HOCON agent networks (Neuro SAN data
model), the challenge's reference browser runtime (nsdeploy-based, from
cognizant-ai-labs/agentic-web), Mozilla Otari (default LLM router; any OpenAI-compatible
provider works with BYOK), Vercel (static hosting; Cloudflare Pages also supported), Node.js test runner, Playwright
(headless Chrome tests). AI-assisted development (Claude Code) — keep or adjust this line to
match the official rules on AI tools.

---

## Description (paste into "About the project")

### Inspiration

In my city most small businesses — hotel apartments, clinics, academies — have a simple
website and a WhatsApp number. Booking means phone calls and back-and-forth. Big platforms
offer AI assistants, but they take a commission and own the customer. The open agentic web
offers another way: each business publishes **its own** agents, and any agent — including
the visitor's — can call them, with the visitor in control.

### What it does

Three fictional sites in the town of Wadi Al-Noor, each a complete open agentic website:

- **Yasmina Garden Suites** (hotel apartments): a 14-night availability calendar, prices,
  house rules and a booking form. Its agents answer questions, check free apartments, fill in
  the booking form and send a booking request — after the visitor confirms it in a dialog
  that shows the real dates, total and contact details.
- **Lulu Dental Clinic**: services, prices, hours and open appointment times; the agents
  find a slot, fill the form and send an appointment request after confirmation. They never
  diagnose or suggest medicines.
- **Wadi Al-Noor Concierge**: tell it "I need an implant consultation and two nights nearby
  for two people in two weeks" and it asks the hotel's and the clinic's **own agent
  networks** for free apartments, prices and open times, then writes a day-by-day plan on
  its page. Before contacting each site it shows a consent card. When you say "book it", the
  hotel opens **its own window**, where you check the stay and type your name and phone; the
  concierge only gets back a request code.

Everything is **bilingual (English and Arabic) with a true right-to-left layout**, switchable
without reloading; the agents answer in the language you write in, including Egyptian
Arabic. And each site works **without any AI key**: an "Instant answers" box gives
rule-based replies (prices, rules, contact, what's free on a date) from the page's own data,
and the concierge can look up its partners' published agent networks with one click.

### How it works (and how it conforms to the spec)

Each site publishes, with CORS, an `agent-manifest.json` (network name, front agent, network
file, LLM router, BYOK router, closed peer policy) and a resolved, data-only network file in
the Neuro SAN HOCON data model, plus `links.json`. The challenge's reference runtime runs the
network **in the visitor's browser**; the visitor picks the provider, model and key in "AI
model settings", and the key goes only to that provider.

The hotel and clinic networks have two agents each: a front agent and a small specialist
that is the only one allowed to send a request (separate permissions). Their grounded
capabilities are **registered site actions** — `get_hotel_info`, `check_availability`,
`fill_booking_form`, `request_booking` (irreversible) and the clinic's equivalents — which
wrap the very same functions the page's own buttons use, so one set of business rules
applies to people and agents alike.

The concierge's network lists the two partners by their **network URLs**. When it calls one,
the runtime shows a consent card, fetches the partner's manifest and network, loads the
partner's **action bridge** in a hidden frame on the partner's origin (shared, public reads
such as live availability) and runs the partner's agents locally on the visitor's key. A
partner's write — a booking — opens in the partner's own window, shared only with the
concierge's exact origin. No private context crosses sites; the visitor's details never pass
through any agent.

All three sites **pass the challenge's own Stage 1 conformance check** (`check_site.mjs`,
every file and page check) and a full end-to-end test in headless Chrome that drives the real
cross-site flow. Hosting is static and free; the site owner pays nothing for model calls.

### Challenges we ran into

- **Making the conformance check happy for the right reasons.** Its scripted model fills tool
  arguments from earlier results, which exposed that our read actions returned empty form
  fields as `""` and a contact phone under a `phone` key. Returning `null` for empty fields
  and naming facts clearly made the irreversible actions open their confirmation dialog as
  intended, and the "asks before irreversible actions" check now passes.
- **Bidirectional text.** Phone numbers and agent chains such as `a → b` reorder inside
  Arabic text; dialog values, chat bubbles and code needed bidi isolation, and CSP has no
  syntax for an IPv6 loopback origin during local testing.
- **Cross-site writes without leaking personal data.** Bookings had to happen on the
  partner's own origin, with the partner's own rules, and return only a reference.
- **Ninety seconds for two businesses.** The runtime gives each message 90 seconds, partner
  networks included, and a first real test on a free Gemini key ran out of time. We cut the
  plan to five model calls in sequence (the first reply makes all its calls at once, the two
  partner networks run in parallel, each partner answers with one read), gave the front agent
  today's date from the page, made the fastest Flash-Lite model the default for free
  Gemini keys, and took the booking tool away from the partners' front agents (in the first
  real run the hotel opened its booking window for a mere availability question). A plan
  now takes 7–8 model requests and about 12–33 seconds end to end on a free Gemini key.
- **Honest outcomes.** A request is not a booking: every reply says reception or the clinic
  calls back to confirm, and the agents report refusals from the site's own rules instead of
  improvising.

### Accomplishments that we're proud of

- Three sites, one shared design, real RTL Arabic, and a working concierge that composes two
  independent businesses' agents with consent cards and partner-owned booking windows.
- Official Stage 1 check: PASS on all three; 25 Node tests and an end-to-end browser test
  pass; the visitor's key never reaches a partner site.
- A "no key" path, so anyone can try the sites in seconds.

### What we learned

Publishing agents as data changes who is in control: the business decides what its agents
can do and which sites can book; the visitor decides the model, the key and which sites to
contact. The hard parts are the trust boundaries — consent, confirmations, where personal
data is typed — not the prompts.

### What's next

- Offer this to real local businesses (the demo sites are based on the kind of one-page sites
  they already have), with requests sent to the owner's WhatsApp or a small server instead of
  the browser.
- More partners for the concierge (restaurants, transport), and discovery through the NANDA
  Index instead of a fixed partner list.
- An Arabic-first model preset and a publisher-funded free tier per site.

---

## 2-minute video script (you on camera, with screen recording)

**Ready-made footage:** `video/screen.mp4` (1920×1080, 1:42) is a recording of the three live
sites with a real model (free Google AI Studio key, `gemini-3.5-flash-lite`): concierge plan
with consent cards, both partners answering, the plan on the page, booking in the hotel's own
window, then the Arabic flow with the site's confirmation dialog. Waits for the model are shown
3× faster. Read the voice-over in `video/NARRATION.md` over it in your own words (it is timed to
the footage), optionally with your face in a corner. The table below is the earlier plan for
recording everything yourself.

Target: 1:50. About 250 spoken words. Record the screen at 1080p; put your camera in a corner.
Before recording: deploy, add an Otari (or other) key on the concierge and hotel sites, clear
earlier plans and requests, and have a terminal ready with the three check results.

| Time | Shot (screen) | You say |
| --- | --- | --- |
| 0:00–0:10 | Your face full screen, then the concierge home page. | "Hi, I'm `<name>`. In my city, small businesses have websites but no booking systems. I gave two of them their own AI agents — on the open web, not on a platform." |
| 0:10–0:25 | Hotel site: scroll apartments → availability calendar → "For other agent sites" box; open `agent-manifest.json` in a tab for one second. | "This hotel publishes its agent network as plain JSON. The browser runs it, with the visitor's own AI key, so the hotel pays nothing and owns its agents." |
| 0:25–0:45 | Click **العربية**; the page flips right-to-left. In the chat, type the Arabic question about two nights; the answer comes in Arabic. Ask it to book; the Arabic confirmation dialog appears; confirm; the request appears under "Your requests". | "It's fully bilingual — Arabic right-to-left. The agent checks live availability, but anything irreversible needs my confirmation in a dialog the site controls, not the model." |
| 0:45–1:15 | Concierge: type *"I need an implant consultation and two nights nearby for two people, starting two weeks from today. Plan it."* Consent card for the hotel → **Allow**; card for the clinic → **Allow**. Point at "Agents working for you". The plan appears in the chat, then scroll to "Your plan". | "Now the concierge. It doesn't scrape anyone: it asks each business's own agents. Before it contacts a site, I approve a card. Their agents run right here, in my browser, on my key — the hotel and the clinic never see my key or this chat. And here's my plan, with real prices and open times." |
| 1:15–1:32 | Type *"Book the apartment."* → Allow → **Open Yasmina Garden Suites** → the hotel's window: type name and phone → **Send the booking request** → the code appears in the chat. | "To book, the hotel opens its own window. I type my details there, so they never pass through any AI agent. The concierge just gets a reference code." |
| 1:32–1:45 | New tab without a key: "Instant answers" box (click Prices, What's free?). Then the terminal with three `Result: PASS` lines. | "No key? Instant answers still work from the page's data. And all three sites pass the challenge's official conformance check." |
| 1:45–1:55 | Back to your face, the three site URLs on screen. | "Open source, static, zero cost. Any small business could have this tomorrow. Thank you!" |

Tips: keep each typed prompt pre-copied so you only paste; if the model is slow, cut the wait
in editing (the video must stay under 2 minutes). Say clearly that the businesses are
fictional demos if you show prices.

---

## Screenshots to upload

Devpost shows the first one as the cover. Files are in `screenshots/` (1366 px wide unless
noted). The `e2e-*` ones were made by `tools/e2e.mjs` with a **scripted stand-in model** (the
chat badge reads `scripted-test-model`); for the final upload, retake the chat screenshots
with a real key while recording the video, or keep these and say in the caption that they
are from the automated test.

| # | File | Caption |
| --- | --- | --- |
| 1 | `e2e-2-concierge-plan-chat.png` | The concierge plans a visit by asking two other sites' agent networks, each after a consent card. |
| 2 | `e2e-3-concierge-plan-on-page.png` | The plan the concierge's agent wrote on its own page, with prices and times from the partners' agents. |
| 3 | `e2e-1-concierge-consent-card.png` | Consent before any contact: the card names the site, its address and the exact request. |
| 4 | `e2e-5-hotel-booking-window.png` | Booking happens in the hotel's own window; the visitor's details never pass through an agent. |
| 5 | `e2e-7-concierge-booking-code.png` | The concierge gets back only a request code and what was booked. |
| 6 | `hotel-ar-top.png` | Fully bilingual: the hotel site in Arabic, right to left. |
| 7 | `e2e-10-hotel-arabic-confirm-dialog.png` | The runtime, not the model, asks before an irreversible action — here in Arabic, with the real dates and total. |
| 8 | `e2e-9-hotel-arabic-answer.png` | The hotel's agent answers in Arabic from live availability. |
| 9 | `hotel-en-full.png` | The hotel site: apartments, live availability calendar, booking form, assistant and "For other agent sites". |
| 10 | `clinic-en-assistant.png` | The clinic's assistant with "Instant answers" that work without any AI key. |
| 11 | `e2e-8-hotel-requests.png` | The booking made through the concierge shows up on the hotel's own site. |
| 12 | `concierge-ar-mobile.png` (390 px) | Works on phones, in Arabic too. |

Optional: a screenshot of the terminal showing `Result: PASS` for the three sites (from
`node tools/conformance.mjs`, or `check_site.mjs` on the live URLs).

---

## Before you press Submit

- [ ] Registered on Devpost and read the official rules (eligibility, AI-tool rules, IP).
- [ ] All three sites deployed on https (hotel is live; clinic and concierge still to deploy), `check_site.mjs` → `Result: PASS` on each live URL
      (ideally with `CONFORMANCE_OTARI_API_KEY` set, so the real-model check P2 runs too).
- [ ] Tried the full flow by hand with a real key (plan, both cards, booking window).
- [ ] Public GitHub repository with this code and the MIT license.
- [ ] Video under 2 minutes, public (or unlisted, if the rules allow) on YouTube, you on camera.
- [ ] Description, links and screenshots pasted; deadline **11 January 2027, 16:00 UTC**.
