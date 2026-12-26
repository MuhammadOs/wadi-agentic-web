// Shared helpers for the Node tests. They run the real runtime (dist/local/<site>/runtime)
// and the real site code, with a scripted model. Build first: node tools/build.mjs local.
// ScriptedModel follows the agentify-website skill's templates/tests/scripted_model.mjs
// (Apache-2.0, cognizant-ai-labs/agentic-web).
import { readFile } from "node:fs/promises";

export const DIST = new URL("../dist/local/", import.meta.url);
export const ORIGINS = JSON.parse(await readFile(new URL("../sites.config.json", import.meta.url), "utf8")).envs.local;

/**
 * A fake model client that replays a fixed script of tool calls and answers.
 */
export class ScriptedModel {
  /**
   * :param steps: [{tool, arguments}] for a tool call or [{text}] for an answer.
   */
  constructor(steps) {
    this.steps = steps;
    this.calls = [];
  }

  /**
   * The next scripted reply, in the shape the runtime expects.
   *
   * :param request: The runtime's request.
   * :return: {content, toolCalls}.
   */
  async chat(request) {
    this.calls.push({ tools: Array.from(request.tools || []), messages: Array.from(request.messages || []) });
    const step = this.steps[this.calls.length - 1];
    if (step === undefined) {
      throw new Error(`ScriptedModel ran out of steps after ${this.steps.length} replies.`);
    }
    if (step.tool) {
      return { content: "", toolCalls: [{ id: `call-${this.calls.length}`, type: "function", function: { name: step.tool, arguments: JSON.stringify(step.arguments || {}) } }] };
    }
    return { content: step.text, toolCalls: [] };
  }

  /**
   * The tool names offered on one call.
   *
   * :param index: The call number, from 0.
   * :return: The names.
   */
  toolNames(index) {
    return this.calls[index].tools.map((tool) => tool.function.name);
  }

  /**
   * The parsed tool results sent back on one call.
   *
   * :param index: The call number, from 0.
   * :return: The tool messages, parsed.
   */
  toolResults(index) {
    return this.calls[index].messages.filter((message) => message.role === "tool").map((message) => JSON.parse(message.content));
  }
}

/**
 * Load one built site's runtime, network, manifest and action registry.
 *
 * :param id: "hotel", "clinic" or "concierge".
 * :param network: The network name.
 * :return: Everything a test needs.
 */
export async function loadSite(id, network) {
  const base = new URL(`${id}/`, DIST);
  const runtime = (file) => import(new URL(`runtime/${file}`, base).href);
  const { ActionRegistry } = await runtime("actions.js");
  const { AgentNetwork, validateNetwork } = await runtime("kernel.js");
  const runner = await runtime("runner.js");
  const { TraceBus } = await runtime("trace.js");
  const config = JSON.parse(await readFile(new URL(`${network}.network.json`, base), "utf8"));
  const manifest = JSON.parse(await readFile(new URL("agent-manifest.json", base), "utf8"));
  const scope = { base: ORIGINS[id], network: network };
  const registry = new ActionRegistry();
  const { registerActions } = await import(new URL("site-actions.js", base).href);
  await registerActions({ register: registry.register.bind(registry, scope) });
  const agentNetwork = new AgentNetwork(config, network);
  const site = {
    base,
    config,
    manifest,
    network: agentNetwork,
    validateNetwork,
    registry,
    scope,
    runner,
    ActionRegistry,
    /**
     * The runner context the engine would build.
     *
     * :param model: The scripted model.
     * :param confirm: The confirmation callback, or undefined.
     * :return: The context.
     */
    context(model, confirm) {
      return {
        network: agentNetwork,
        manifest,
        actions: registry,
        baseOrigin: ORIGINS[id],
        displayOrigin: new URL(ORIGINS[id]).host,
        trace: new TraceBus(),
        isTop: true,
        frontMan: agentNetwork.findFrontMan(),
        history: [],
        llm: model,
        confirmWebsiteActions: confirm,
      };
    },
    /**
     * An agent's tool for a website action, or undefined when not offered.
     *
     * :param ctx: The context.
     * :param agent: The agent's name.
     * :param name: The action name, without "website_".
     * :return: The tool entry.
     */
    async tool(ctx, agent, name) {
      const table = await runner.buildToolTable(ctx, agentNetwork.getAgentSpec(agent), [], null);
      return table.toolByName.get(`website_${name}`);
    },
    /**
     * Run a read action directly.
     *
     * :param name: The action name.
     * :param args: The arguments.
     * :return: The action's result.
     */
    async read(name, args = {}) {
      const entry = registry.catalog(scope).find((item) => item.name === name);
      const plan = registry.prepare({ kind: "action", action: entry.ref, arguments: args });
      const receipts = await registry.execute(plan, async () => true, "test");
      return receipts[0].result;
    },
  };
  return site;
}

/**
 * Register a site's bridge actions in a fresh registry.
 *
 * :param site: From loadSite().
 * :return: The bridge's catalog entries.
 */
export async function bridgeCatalog(site) {
  const registry = new site.ActionRegistry();
  const { registerActions } = await import(new URL("bridge/bridge-actions.js", site.base).href);
  await registerActions({ register: registry.register.bind(registry, site.scope) });
  return [...registry.entries.values()];
}
