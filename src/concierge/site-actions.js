// Registers the concierge page's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
import { App } from "./js/page.js";
import { PlanStore } from "./js/plan-store.js";

/**
 * The concierge's actions: read the plan and partners, and write the plan on the page.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.readAction());
    actions.register(SiteActions.planAction());
  }

  /**
   * The read of today's date, the plan and the partner sites.
   *
   * :return: The action definition.
   */
  static readAction() {
    return {
      name: "get_trip_plan",
      description: "Read today's date, the visitor's trip plan on this page, the page's language, what this site cannot do, and the partner sites (their tool names, what they offer, their page links and network URLs). Call it first in each turn that needs today's date, the plan or a partner's link.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  /**
   * The write that replaces the plan shown on the page.
   *
   * :return: The action definition.
   */
  static planAction() {
    return {
      name: "set_trip_plan",
      description: "Call it only when the visitor asks for a plan, or to change it. Replaces the whole trip plan on the page with these items, in one call; an empty list clears it. Use only facts from partner replies and the visitor. Books nothing. Returns the saved plan, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["items"],
        properties: {
          items: {
            type: "array",
            maxItems: PlanStore.MAX_ITEMS,
            description: "The whole plan, one item per step.",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["date", "title"],
              properties: {
                date: { type: "string", format: "date", description: "YYYY-MM-DD." },
                time: { type: "string", maxLength: 5, description: "HH:MM, 24-hour, if known." },
                title: { type: "string", maxLength: 120, description: "What happens, in the visitor's language." },
                place: { type: "string", maxLength: 120, description: "Where, such as the partner's name." },
                source: { type: "string", enum: PlanStore.SOURCES, description: "Where the fact came from: a partner tool name, the visitor, or the concierge." },
                note: { type: "string", maxLength: 200, description: "Price, request code, or what is still to confirm." },
              },
            },
          },
        },
      },
      execute: (args) => App.page.setPlan(args.items),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
