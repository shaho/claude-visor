import type { RunningTool } from "../running-tool.ts";
import type { ResolvedTheme, SegmentTheme } from "../theme.ts";
import { bar, thresholdColor } from "./bar.ts";
import { visibleLength, type Style } from "./style.ts";

const ROW_BAR_CELLS = 6;
const MIN_NAME = 8;

export type AgentTaskStatus =
  "pending" | "running" | "completed" | "failed" | "killed" | "paused";

// What one agent row is drawn from: the part of Claude Code's agent record the
// row shows. `model` and `contextWindowSize` are absent together while the
// engine has no model for the agent.
export interface AgentRowFacts {
  name: string;
  status: AgentTaskStatus;
  model?: string;
  contextWindowSize?: number;
  tokenCount: number;
  startTime: number; // ms since the epoch
}

// `columns` is the row body's width where the surface measures it; with none
// the row keeps every segment. `tool` is the agent's running tool, shown last
// and dropped first.
export function renderAgentRow(
  agent: AgentRowFacts,
  columns: number | undefined,
  style: Style,
  now: Date,
  tool: RunningTool | null,
  theme: ResolvedTheme,
): string {
  return row(agent, columns ?? Infinity, style, now.getTime(), tool, theme);
}

interface RowParts {
  tokens: boolean;
  elapsed: boolean;
  model: boolean;
  gauge: boolean;
  minName: number;
}

// Width budget (§4.2): truncate the name first (to a minimum), then drop the
// tokens segment; below that, shed elapsed, model, and gauge so the row can
// never exceed `columns`.
const LEVELS: RowParts[] = [
  { tokens: true, elapsed: true, model: true, gauge: true, minName: MIN_NAME },
  { tokens: false, elapsed: true, model: true, gauge: true, minName: 1 },
  { tokens: false, elapsed: false, model: true, gauge: true, minName: 1 },
  { tokens: false, elapsed: false, model: false, gauge: true, minName: 1 },
  { tokens: false, elapsed: false, model: false, gauge: false, minName: 1 },
];

function row(
  task: AgentRowFacts,
  columns: number,
  style: Style,
  nowMs: number,
  tool: RunningTool | null,
  theme: ResolvedTheme,
): string {
  const name = task.name;
  const fits = (s: string) => visibleLength(s) <= columns;
  const agentSeg = (segName: string) =>
    theme.segments.agents.find((s) => s.name === segName);

  // The tool fragment is the last segment and drops before any other one.
  // Only a running agent shows one, so a finished row never shows stale work.
  if (tool && task.status === "running") {
    const g = style.glyphs;
    const fragment =
      style.paint(agentSeg("tool")?.fg, g.running) +
      ` ${style.bold(tool.name)}` +
      (tool.label ? style.dim(` ${tool.label}`) : "");
    const full =
      build(task, name, LEVELS[0]!, style, nowMs, theme) + style.sep + fragment;
    if (fits(full)) return full;
  }

  for (const level of LEVELS) {
    const full = build(task, name, level, style, nowMs, theme);
    if (fits(full)) return full;
    const len = name.length - (visibleLength(full) - columns);
    if (len >= level.minName) {
      const s = build(
        task,
        truncate(name, len, style),
        level,
        style,
        nowMs,
        theme,
      );
      if (fits(s)) return s;
    }
  }
  return build(
    task,
    truncate(name, 1, style),
    LEVELS.at(-1)!,
    style,
    nowMs,
    theme,
  );
}

function truncate(name: string, len: number, style: Style): string {
  if (name.length <= len) return name;
  const ellipsis = style.glyphs.ellipsis;
  return name.slice(0, Math.max(1, len - ellipsis.length)) + ellipsis;
}

function build(
  task: AgentRowFacts,
  name: string,
  parts: RowParts,
  style: Style,
  nowMs: number,
  theme: ResolvedTheme,
): string {
  const model = parts.model ? shortModel(task.model) : undefined;
  const statusSeg = theme.segments.agents.find((s) => s.name === "status")!;
  const gaugeSeg = theme.segments.agents.find((s) => s.name === "gauge")!;
  const head =
    statusGlyph(task.status, style, statusSeg) +
    (name ? ` ${style.bold(name)}` : "") +
    (model ? ` ${style.dim(`[${model}]`)}` : "") +
    (parts.gauge ? ` ${gauge(task, style, gaugeSeg)}` : "");
  const segments = [
    head,
    parts.tokens ? humanTokens(task.tokenCount) : undefined,
    parts.elapsed ? elapsed(task.startTime, nowMs) : undefined,
  ];
  return segments.filter((s) => s !== undefined).join(style.sep);
}

function statusGlyph(
  status: AgentTaskStatus,
  style: Style,
  seg: SegmentTheme,
): string {
  const g = style.glyphs;
  switch (status) {
    case "running":
      return style.paint(seg.warn, g.running);
    case "completed":
      return style.paint(seg.ok, g.completed);
    case "failed":
      return style.paint(seg.critical, g.failed);
    case "pending":
      return style.dim(g.pending);
    case "paused":
      return style.dim(g.paused);
    case "killed":
      return style.dim(g.killed);
  }
}

function gauge(task: AgentRowFacts, style: Style, seg: SegmentTheme): string {
  const size = task.contextWindowSize;
  const tokens = task.tokenCount;
  if (size === undefined || size <= 0) {
    const dashes = style.glyphs.naDash.repeat(ROW_BAR_CELLS);
    return `${style.dim(dashes)} ${style.dim("n/a")}`;
  }
  const pct = (tokens / size) * 100;
  const pctText = style.paint(thresholdColor(pct, seg), `${Math.round(pct)}%`);
  return `${bar(pct, ROW_BAR_CELLS, style, seg)} ${pctText}`;
}

function shortModel(model: string | undefined): string | undefined {
  if (model === undefined || model === "") return undefined;
  return /(fable|opus|sonnet|haiku)/i.exec(model)?.[1]?.toLowerCase() ?? model;
}

function humanTokens(count: number): string {
  return count >= 1_000_000
    ? `${(count / 1_000_000).toFixed(1)}M`
    : `${(count / 1_000).toFixed(1)}k`;
}

function elapsed(startTime: number, nowMs: number): string {
  const seconds = Math.max(0, Math.floor((nowMs - startTime) / 1000));
  return `${Math.floor(seconds / 60)}m${String(seconds % 60).padStart(2, "0")}s`;
}
