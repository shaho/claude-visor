// A tool call that has started and not finished, as the HUD shows it. Kept
// apart from transcript.ts so the hooks module, which has no Node, can use it.
export interface RunningTool {
  name: string;
  label: string;
}

// The short words shown beside a running tool's name: the file's base name, or
// the call's own description (Bash, Agent). Shared by the tool line, which reads
// tool inputs from the transcript, and the agent rows, which get them live.
export function toolLabel(input: unknown): string {
  const i = input as Record<string, unknown> | undefined;
  if (typeof i?.file_path === "string")
    return i.file_path.split("/").at(-1) ?? "";
  if (typeof i?.description === "string") return i.description;
  return "";
}
