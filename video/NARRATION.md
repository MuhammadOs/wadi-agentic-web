# Voice-over for `video/screen.mp4` (1:42)

Read this in your own voice over the screen recording, and change any words you like: say
it the way you would explain the project to a friend. Short sentences, no rush. Total speaking
time is about 1:35, so you have a little air at the end.

The footage is the live sites with a real model (your free Google AI Studio key,
`gemini-3.5-flash-lite`). Waiting for the AI is shown three times faster; the captions column
tells you where. If you add your face on camera, put it in a corner, or record a 3-second
"Hi, I'm …" shot before the screen video.

| Time | On screen | You say |
| --- | --- | --- |
| 0:00 – 0:06 | The concierge's home page | "Hi, I'm `<your name>`. This is Wadi Al-Noor Concierge — one of three open agentic websites I built." |
| 0:06 – 0:11 | Partner sites; "Look up their published agent networks" | "Its partners are a hotel and a dental clinic. Each site publishes its own AI agents, as a public file." |
| 0:11 – 0:17 | Typing the request | "I ask for an implant consultation and two nights nearby, in two weeks." |
| 0:17 – 0:24 | Two consent cards | "Before it contacts another site, my browser asks me. I allow the hotel… then the clinic." |
| 0:24 – 0:30 | Agents panel working *(3× faster)* | "Now the hotel's and the clinic's own agents run right here, in my browser, on my own key. They never see the key." |
| 0:30 – 0:36 | The answer in the chat | "They answer with real free dates, prices and open times." |
| 0:36 – 0:44 | "Your plan" on the page | "And the concierge writes my plan on its page." |
| 0:44 – 0:50 | "Please book the One-Bedroom Apartment" → card → Allow | "Now I ask it to book the apartment. Again, I allow the contact." |
| 0:50 – 1:00 | The hotel's own window; typing name and phone | "The hotel opens its own window. I type my name and phone there — so they never pass through an AI agent." |
| 1:00 – 1:07 | The request code in the chat | "The concierge only gets back a request code." |
| 1:07 – 1:16 | Hotel site switches to Arabic | "This is the hotel's own site. It works in Arabic and English, right to left." |
| 1:16 – 1:24 | Arabic question and answer *(wait 3× faster)* | "I ask in Arabic. It answers in Arabic, from the hotel's live calendar." |
| 1:24 – 1:33 | Arabic booking → confirmation dialog | "When I ask it to book, the site itself asks me to confirm. Not the AI." |
| 1:33 – 1:42 | The request on the page | "All three sites pass the challenge's official check. They're static, open source, and the businesses pay nothing for AI. Thank you!" |

## Before you upload

- Keep the final video under 2:00 (the screen part is 1:42).
- If you mention prices or names, they're from fictional demo businesses — the sites say so.
- Upload to YouTube (public or unlisted, whichever the rules allow) and paste the link into
  `SUBMISSION.md` and Devpost.

To re-record (about 20 model requests on the free tier, with off-camera pauses so the
per-minute limit is never hit): `node tools/record-demo.mjs`. To re-cut the saved recording
without new requests: `node tools/record-demo.mjs --edit-only`. Exact step times are in
`video/timeline.json`.
