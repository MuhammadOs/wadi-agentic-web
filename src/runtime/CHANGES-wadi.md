# Changes this project made to the reference runtime

The runtime in this folder is the agentify-website skill's runtime from
cognizant-ai-labs/agentic-web (commit 3655714, Apache-2.0, see LICENSE.txt and README.md),
copied into each site by tools/build.mjs. This project changed one line:

- `ui.js`: the default model filled in for a Google AI Studio key (`AIza…`/`AQ.…`) is
  `models/gemini-3.5-flash-lite` instead of `models/gemini-3.8-flash`. Flash-Lite answers
  faster, so a concierge message that runs two partner networks finishes well inside the
  runtime's 90 seconds. A visitor can still type another model under Advanced settings.

None of the texts or class names the Stage 1 check reads (conformance/how_it_works.md,
"When the check changes") were changed.
