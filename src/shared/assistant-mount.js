// Mounts the browser runtime's chat in the page's assistant section. Adapted from the
// agentify-website skill's templates/site.js (Apache-2.0, cognizant-ai-labs/agentic-web):
// the same boot, confirmation dialog and consent focus, with words in English and Arabic.
// Each site's site.js sets GREETING, DIALOGS and reviewDetails, then calls start().
import { Dates } from "./dates.js";
import { Lang } from "./lang.js";

/**
 * Boots the browser runtime in the page's assistant section.
 *
 * It points the runtime at the site's folder, so the manifest, network and actions load
 * from the same place as the page. Before each irreversible action of this page, it
 * shows its own confirmation dialog, written for the visitor, in the page's language.
 */
export class AssistantMount {
  /**
   * The first chat message once the visitor has a key, as {en, ar}.
   */
  static GREETING = { en: "", ar: "" };

  /**
   * The confirmation dialog's words for each irreversible action of this page, as
   * {action: {en: {title, sentence, confirm, decline}, ar: {...}}}.
   */
  static DIALOGS = {};

  /**
   * The readable details of one irreversible action: {label: value}, or {refusal: reason}
   * when the site's own check refuses it. Each site sets this.
   *
   * :param action: The action name.
   * :param args: The action's arguments.
   * :param lang: "en" or "ar".
   * :return: The details.
   */
  static reviewDetails = (action, args, lang) => ({});

  /**
   * The runtime's engine once booted.
   */
  static engine = null;

  /**
   * Boot the runtime and report the result in the status line.
   *
   * :param siteBase: The folder that holds agent-manifest.json, ending in "/".
   * :return: The runtime engine, or null when boot failed.
   */
  static async start(siteBase) {
    const status = document.querySelector("#assistant-status");
    try {
      // Load the runtime here, so a missing or broken runtime is reported too.
      const { boot } = await import(new URL("runtime/index.js", siteBase).href);
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.addTodayContext();
      setInterval(AssistantMount.addTodayContext, 60000);
      AssistantMount.watchForSlowModel();
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      const needsKey = AssistantMount.needsKey(booted.engine);
      status.replaceChildren(needsKey
        ? Lang.el("span", "The AI assistant needs your own AI provider key: open \"AI model settings\" under the chat. Until then, try the instant answers.", "يحتاج المساعد الذكي إلى مفتاح مزوّد الذكاء الاصطناعي الخاص بك: افتح \"AI model settings\" أسفل المحادثة. وحتى ذلك الحين جرّب الإجابات الفورية.")
        : Lang.el("span", "Assistant connected to this page.", "المساعد متصل بهذه الصفحة."));
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      // The page must keep working without the assistant.
      status.replaceChildren(Lang.el("span", "The assistant could not load. You can still use the page directly.", "تعذّر تحميل المساعد. ما زال بإمكانك استخدام الصفحة مباشرة."));
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /**
   * The line the page adds to the front agent's prompt, before today's date.
   */
  static TODAY_MARK = "\n\n[From this page] Today is ";

  /**
   * Give this site's front agent today's date, so it can work out dates without spending
   * a model round trip on a read action. The published network stays as it is: this adds
   * one line to the loaded copy's instructions, for this page only. Partner networks this
   * site calls are not changed; they get exact dates in the request.
   */
  static addTodayContext() {
    const engine = AssistantMount.engine;
    const front = engine?.top?.manifest?.networks?.[0]?.front_man;
    const spec = front ? engine.top.network?.getAgentSpec?.(front) : null;
    if (!spec || typeof spec.instructions !== "string") {
      return;
    }
    const today = Dates.today();
    const base = spec.instructions.split(AssistantMount.TODAY_MARK)[0];
    spec.instructions = `${base}${AssistantMount.TODAY_MARK}${today} (${Dates.describe(today).en}).`;
  }

  /**
   * When a message runs out of time, add a tip that names a faster free model.
   */
  static watchForSlowModel() {
    const messages = document.querySelector("#ns-msgs");
    if (!messages) {
      return;
    }
    const observer = new MutationObserver(() => {
      for (const message of messages.querySelectorAll(".ns-msg.bot:not(.wadi-tip)")) {
        if (message.textContent.includes("did not finish within the 90 seconds") && !message.dataset.wadiTipped) {
          message.dataset.wadiTipped = "1";
          const tip = document.createElement("div");
          tip.className = "ns-msg bot wadi-tip";
          tip.textContent = `${AssistantMount.SLOW_TIP.en}\n\n${AssistantMount.SLOW_TIP.ar}`;
          message.after(tip);
        }
      }
    });
    observer.observe(messages, { childList: true, subtree: true, characterData: true });
  }

  /**
   * The tip shown after a message runs out of time.
   */
  static SLOW_TIP = {
    en: "Tip: use a faster model. In ⚙ AI model settings → Advanced settings, set Model to gemini-3.5-flash-lite (Google AI Studio's fastest), or paste a free Groq key from console.groq.com/keys, which is faster still. Then send your message again.",
    ar: "نصيحة: استخدم نموذجاً أسرع. من ⚙ AI model settings ← Advanced settings اكتب في Model القيمة gemini-3.5-flash-lite (الأسرع في Google AI Studio)، أو الصق مفتاح Groq مجانياً من console.groq.com/keys وهو أسرع. ثم أرسل رسالتك مرة أخرى.",
  };

  /**
   * Tell whether the chat needs the visitor's key before it can answer, as the runtime's
   * "API key required" badge does.
   *
   * :param engine: The runtime's engine.
   * :return: True when the site uses a real model, does not pay for it, and has no key.
   */
  static needsKey(engine) {
    return !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  }

  /**
   * Replace the runtime's general first chat message with the greeting, in both
   * languages, since the visitor may write in either.
   */
  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = `${AssistantMount.GREETING.en}\n\n${AssistantMount.GREETING.ar}`;
    }
  }

  /**
   * The dialog words of an action in the page's language.
   *
   * :param action: The action name.
   * :return: {title, sentence, confirm, decline}.
   */
  static words(action) {
    return AssistantMount.DIALOGS[action][Lang.current()];
  }

  /**
   * Ask the visitor to confirm actions before they run. One of this page's actions in
   * DIALOGS gets this page's dialog. Anything else, such as a partner site's action, gets
   * the runtime's own dialog.
   *
   * :param items: The actions waiting for confirmation.
   * :return: True when the visitor confirms.
   * :raises Error: The site's reason when its own check refuses the action, or when a chat
   *   form bundles one of this page's DIALOGS actions with other actions.
   */
  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].en.confirm}" needs its own confirmation, so ask the assistant to do that on its own.`);
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        // The runtime runs nothing and gives the agent this reason.
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Ask the visitor, with the runtime's consent card, whether to contact a partner site.
   *
   * :param info: What the card shows.
   * :return: "allow", "always" or "decline".
   */
  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  /**
   * Name the newest consent card for screen readers and move focus to its title, unless
   * the visitor is typing in the page's own form.
   */
  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    title.tabIndex = -1;
    title.focus();
  }

  /**
   * Work out what the dialog says for one action.
   *
   * :param item: An action waiting for confirmation.
   * :return: The words, details, exact call and the site's refusal, if any.
   */
  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments, Lang.current()) || {};
    } catch (error) {
      console.error("Could not add details to the confirmation dialog", error);
    }
    const refusal = details.refusal;
    delete details.refusal;
    return {
      ...AssistantMount.words(item.action),
      details: details,
      refusal: refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  /**
   * Open the confirmation dialog: a question, a plain sentence, the readable details, the
   * exact call under "Technical details", and two buttons.
   *
   * :param content: What the dialog says.
   * :param resolve: Receives true when the visitor confirms.
   */
  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = Lang.current() === "ar" ? "التفاصيل التقنية" : "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      exact.open = true;
    }
    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  /**
   * Remove the closed dialog and report the visitor's choice.
   *
   * :param dialog: The dialog.
   * :param resolve: Receives true when the visitor pressed the confirm button.
   */
  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  /**
   * Put focus back in the chat input when a dialog or card left it on the page body.
   */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}
