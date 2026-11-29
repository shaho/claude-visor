import { atom, read, update } from "claude-code";
import type { Register } from "claude-code";

import type { AgentToolCall } from "../types";
import { renderAgentRow } from "../src/render/agent-rows.ts";
import { makeStyle } from "../src/render/style.ts";
import { resolveTheme, type ThemeReader } from "../src/theme.ts";
import { toolLabel } from "../src/running-tool.ts";

// Change the tag when AgentToolCall changes: it declines what an earlier
// version stored, which outlives a reload.
const runningTools = atom(
  { plugin: "claude-visor", key: "runningTools" } as const,
  {},
  { shape: "running-tools-1" },
);

export const register: Register = (on) => {
  // Calls in the main loop carry no agentId: the main line's tool line covers
  // those from the transcript.
  on("tool.call", async ($, e, next) => {
    const agentId = e.agentId;
    if (agentId === undefined) return next(e);
    const call: AgentToolCall = {
      callId: e.tool_use_id,
      name: e.tool,
      label: toolLabel(e),
    };
    await update($, runningTools, (all) => ({
      ...all,
      [agentId]: [...(all[agentId] ?? []), call],
    }));
    try {
      return await next(e);
    } finally {
      await update($, runningTools, (all) => {
        const rest = (all[agentId] ?? []).filter(
          (c) => c.callId !== call.callId,
        );
        const { [agentId]: _, ...others } = all;
        return rest.length > 0 ? { ...others, [agentId]: rest } : others;
      });
    }
    // The HUD never blocks a tool: on any failure the call goes on (a `next`
    // already called replays its result instead of running the tool again).
  }).catch(($, e, next) => next(e));

  on("ui.render", { component: "AgentRow" }, async ($, e, next) => {
    if ((await $.env.get("CLAUDE_VISOR_DISABLE")) === "1") return next(e);
    const agent = e.props;
    const env = {
      HOME: await $.env.get("HOME"),
      CLAUDE_VISOR_THEME: await $.env.get("CLAUDE_VISOR_THEME"),
      CLAUDE_VISOR_ASCII: await $.env.get("CLAUDE_VISOR_ASCII"),
      NO_COLOR: await $.env.get("NO_COLOR"),
      COLORTERM: await $.env.get("COLORTERM"),
      TERM: await $.env.get("TERM"),
    };
    const readFile: ThemeReader = (path) =>
      $.fs
        .read(path)
        .catch((error: Error) =>
          / failed: ENOENT$/.test(error.message)
            ? undefined
            : Promise.reject(error),
        );
    const { theme } = await resolveTheme({
      read: readFile,
      env,
      projectDir: agent.cwd,
    });
    const showTool = (await $.env.get("CLAUDE_VISOR_NO_TRANSCRIPT")) !== "1";
    const tool = showTool
      ? ((await read($, runningTools))[agent.id]?.at(-1) ?? null)
      : null;
    const body = renderAgentRow(
      {
        // A teammate goes by its name in the team; a subagent by its type
        // (Explore, general-purpose), as the agent panel always showed it.
        name:
          agent.kind === "in_process_teammate"
            ? (agent.name ?? agent.type)
            : agent.type,
        status: agent.taskStatus,
        model: agent.model,
        contextWindowSize: agent.contextWindowSize,
        tokenCount: agent.tokenCount,
        startTime: agent.startTime,
      },
      agent.columns,
      makeStyle(env, { theme }),
      new Date(await $.clock.now()),
      tool,
      theme,
    );
    return next({ ...e, props: { ...agent, body } });
  });
};
