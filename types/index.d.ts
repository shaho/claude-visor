// A tool call a subagent's loop is running now: `callId` is its tool_use_id.
// Structurally a RunningTool (src/running-tool.ts) plus the call's id; the
// contract must stay self-contained, so it is spelled out here.
export type AgentToolCall = { callId: string; name: string; label: string };

declare module "claude-code" {
  interface PluginState {
    "claude-visor": {
      // Agent id → its running tool calls, oldest first.
      runningTools: Shaped<Record<string, AgentToolCall[]>>;
    };
  }
}
