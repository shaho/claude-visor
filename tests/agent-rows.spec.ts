import { describe, expect, test } from "bun:test";
import {
  renderAgentRow,
  type AgentRowFacts,
  type AgentTaskStatus,
} from "../src/render/agent-rows.ts";
import { makeStyle, palette, visibleLength } from "../src/render/style.ts";
import { defaultTheme } from "../src/theme.ts";

const NOW = new Date(1_800_000_000_000);
const st = makeStyle({ COLORTERM: "truecolor" });
const theme = defaultTheme();

const explore: AgentRowFacts = {
  name: "Explore",
  status: "running",
  model: "claude-haiku-4-5-20251001",
  contextWindowSize: 200_000,
  tokenCount: 68_000,
  startTime: NOW.getTime() - 135_000,
};

const render = (
  agent: AgentRowFacts,
  columns: number | undefined = 120,
  tool: Parameters<typeof renderAgentRow>[4] = null,
) => renderAgentRow(agent, columns, st, NOW, tool, theme);

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");

describe("gauge row", () => {
  test("glyph, bold name, dim model, gauge, tokens, elapsed", () => {
    const row = render(explore);
    expect(row).toContain(st.fg(palette.yellow, st.glyphs.running));
    expect(row).toContain(st.bold("Explore"));
    expect(row).toContain(st.dim("[haiku]"));
    expect(row).toContain(st.fg(palette.green, "34%"));
    expect(row).toContain("68.0k");
    expect(row).toContain("2m15s");
  });

  test("an agent without a model shows the n/a gauge", () => {
    const row = render({
      name: "general-purpose",
      status: "running",
      tokenCount: 800,
      startTime: NOW.getTime() - 41_000,
    });
    expect(row).toContain(st.dim(st.glyphs.naDash.repeat(6)));
    expect(row).toContain(st.dim("n/a"));
    expect(plain(row)).not.toContain("[");
    expect(row).toContain("0.8k");
    expect(row).toContain("0m41s");
  });

  test("model short-names and gauge thresholds", () => {
    const review = render({
      ...explore,
      model: "claude-sonnet-5",
      tokenCount: 142_000,
    });
    expect(review).toContain(st.dim("[sonnet]"));
    expect(review).toContain(st.fg(palette.yellow, "71%"));
    const fixer = render({
      ...explore,
      model: "claude-fable-5",
      tokenCount: 12_400,
    });
    expect(fixer).toContain(st.dim("[fable]"));
    expect(fixer).toContain(st.fg(palette.green, "6%"));
  });

  test("with no measured width the row keeps every segment", () => {
    expect(render(explore, undefined)).toBe(render(explore, 1_000));
  });
});

describe("status glyphs", () => {
  const glyphFor = (status: AgentTaskStatus) =>
    render({ ...explore, status }).split(" ")[0]!;

  test("each task status maps to its glyph and color", () => {
    expect(glyphFor("running")).toBe(st.fg(palette.yellow, st.glyphs.running));
    expect(glyphFor("completed")).toBe(
      st.fg(palette.green, st.glyphs.completed),
    );
    expect(glyphFor("failed")).toBe(st.fg(palette.red, st.glyphs.failed));
    expect(glyphFor("pending")).toBe(st.dim(st.glyphs.pending));
    expect(glyphFor("paused")).toBe(st.dim(st.glyphs.paused));
    expect(glyphFor("killed")).toBe(st.dim(st.glyphs.killed));
  });
});

describe("columns budget", () => {
  const long = { ...explore, name: "very-long-agent-name-for-truncation" };

  test("name truncates first, then tokens drop; never over budget", () => {
    const fullLen = visibleLength(render(long, 200));
    let truncStart = -1;
    let tokensGone = -1;
    for (let cols = fullLen + 2; cols >= 14; cols--) {
      const row = render(long, cols);
      expect(visibleLength(row)).toBeLessThanOrEqual(cols);
      const text = plain(row);
      if (truncStart === -1 && text.includes(st.glyphs.ellipsis))
        truncStart = cols;
      if (tokensGone === -1 && !text.includes("68.0k")) tokensGone = cols;
    }
    expect(truncStart).toBeGreaterThan(tokensGone);
    expect(tokensGone).toBeGreaterThan(0);
  });
});

describe("running tool fragment", () => {
  const read = { name: "Read", label: "token.ts" };
  const fragment =
    st.sep +
    st.fg(palette.yellow, st.glyphs.running) +
    ` ${st.bold("Read")}` +
    st.dim(" token.ts");

  test("a running agent's tool is the row's last segment", () => {
    expect(render(explore, 120, read)).toBe(render(explore) + fragment);
  });

  test("a finished agent never shows a tool", () => {
    const done = { ...explore, status: "completed" as const };
    expect(render(done, 120, read)).toBe(render(done));
  });

  test("narrow columns drop the fragment before any other segment", () => {
    const row = render(explore, 46, read);
    expect(row).toBe(render(explore, 46));
    expect(row).not.toContain("token.ts");
  });
});
