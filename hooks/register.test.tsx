import { expect, mock, test } from "claude-code/testing";
import type { AgentInfo } from "claude-code";

import { renderAgentRow } from "../src/render/agent-rows.ts";
import { makeStyle } from "../src/render/style.ts";
import { defaultTheme } from "../src/theme.ts";

const NOW = 1_800_000_000_000;
const ENV = { HOME: "/home/u", COLORTERM: "truecolor" };

const AGENT: AgentInfo = {
  id: "a1",
  description: "Find the auth code",
  type: "Explore",
  status: "running",
  kind: "local_agent",
  taskStatus: "running",
  label: "Find the auth code",
  startTime: NOW - 135_000,
  cwd: "/repo",
  model: "claude-haiku-4-5-20251001",
  contextWindowSize: 200_000,
  tokenCount: 68_000,
  tokenSamples: [68_000],
  hasRow: true,
};

const expected = (tool: { name: string; label: string } | null) =>
  renderAgentRow(
    {
      name: "Explore",
      status: "running",
      model: AGENT.model,
      contextWindowSize: AGENT.contextWindowSize,
      tokenCount: AGENT.tokenCount,
      startTime: AGENT.startTime,
    },
    80,
    makeStyle(ENV, { theme: defaultTheme() }),
    new Date(NOW),
    tool,
    defaultTheme(),
  );

// The test's own ui.render hook stands for the engine: it records the body
// the mod passed down. The engine draws `body`'s escapes itself, which a Text
// child may not hold, so this stand-in draws a placeholder.
function engineRow(on: Parameters<Parameters<typeof test>[1]>[1]) {
  const bodies: (string | undefined)[] = [];
  on("ui.render", { component: "AgentRow" }, ($, e) => {
    bodies.push(e.props.body);
    const { Text } = $.ui.resolve(e);
    return <Text>engine row</Text>;
  });
  return bodies;
}

const mountRow = (
  $: Parameters<Parameters<typeof test>[1]>[0],
  surface: "terminal" | "desktop",
) =>
  $.ui.mount({
    plugin: "claude-visor",
    surface,
    component: "AgentRow",
    requestId: AGENT.id,
    props: { ...AGENT, rowIds: [AGENT.id], columns: 80, isHidden: false },
  });

test("a subagent row is drawn as the claude-visor gauge row", async ($, on) => {
  mock.env(on, ENV);
  mock.clock(on, { now: NOW });
  on("fs.read", () => ({ deny: "fs.read failed: ENOENT" }));
  const bodies = engineRow(on);

  for (const surface of ["terminal", "desktop"] as const) {
    const ui = await mountRow($, surface);
    expect(bodies.at(-1)).toBe(expected(null));
    await ui.unmount();
  }
});

test("the tool a subagent runs shows on its row until the call ends", async ($, on) => {
  mock.env(on, ENV);
  mock.clock(on, { now: NOW });
  on("fs.read", () => ({ deny: "fs.read failed: ENOENT" }));
  const bodies = engineRow(on);
  let finish = () => {};
  const finished = new Promise<void>((resolve) => (finish = resolve));
  on("tool.call", async () => {
    await finished;
    return { result: {} };
  });

  const call = $.tool.call({
    tool: "Read",
    file_path: "/repo/src/token.ts",
    agentId: "a1",
  });
  const ui = await mountRow($, "terminal");
  expect(bodies.at(-1)).toBe(expected({ name: "Read", label: "token.ts" }));

  finish();
  await call;
  await ui.unmount();
  await mountRow($, "terminal");
  expect(bodies.at(-1)).toBe(expected(null));
});

test("CLAUDE_VISOR_DISABLE=1 leaves the engine's own row", async ($, on) => {
  mock.env(on, { ...ENV, CLAUDE_VISOR_DISABLE: "1" });
  const bodies = engineRow(on);

  const ui = await mountRow($, "terminal");
  expect(bodies.at(-1)).toBeUndefined();
  await ui.unmount();
});
