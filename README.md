![claude-visor](https://shieldcn.dev/header/graph.svg?title=claude-visor&subtitle=HUD+for+Claude+Code.&logo=claude&mode=light)

![Bun](https://shieldcn.dev/badge/Bun.svg?variant=secondary&brand=bun&mode=light)

# claude-visor

HUD for Claude Code. It renders both the status line and the subagent panel as
one single product: the status line from the JSON data Claude Code gives it,
plus read-only peeks at the session transcript and todo store for live activity,
and the subagent rows from a mod (a hooks module Claude Code loads). It never
uses the network for rendering, and anything it can't read it simply leaves out.

```
Fable 5 high ∴ │ ███░░░░░ 43%/200k │ 5h 62% ⇡9% ⟳2h14m │ 7d 31% ⇣12% │ main claude-visor │ $4.12
```

## The main line

One dense line, in segments:

- Model name and reasoning effort, with ∴ if extended reasoning is enabled. The
  model name uses color that is a tint of the session id and worktree, which
  makes it easy to distinguish parallel terminals from each other.
- Context bar: green below 70% usage, yellow up to 85%, and red if it is over.
- 5-hour and 7-day rate limits with a pace delta (⇡ red when you reason faster
  than the period allows, ⇣ green when you reason slower) and a countdown to
  reset for the 5-hour period. 5-hour periods are only displayed on
  subscriptions where Claude Code displays rate limits; API key sessions don't
  have them at all.
- Git branch and repository name.
- Cost of the session in dollars.
- Faint ↑ if there is a new release.

Each segment renders within its own guard. Any missing or incorrect data causes
the segment to be ignored, but the rest to render anyway, since the Claude Code
will blank out the entire line if the command fails. If the terminal width
narrows, the context bar gets narrower first, followed by dropping segments in
order (repository name, cost, 7-day, git).

## Live activity

Two more lines appear below the main line while there is something to show, read
from the session transcript and the todo store — never from the network:

```
◐ Edit auth.ts │ ✓ Read ×3 │ ✓ Bash ×2
██░░░ 2/5 Fix authentication bug in session middleware
```

- The tool line shows what Claude is doing right now: running tools first
  (spinner, name, file or command description), then this turn's completed tools
  with their counts. It covers the current turn only and disappears when you
  send the next prompt.
- The todo line shows a mini progress bar, the done/total count, and the
  in-progress todo. It hides when there are no todos or all are completed.

An idle session renders exactly the single main line. If the transcript can't be
read — wrong permissions, a format change in a future Claude Code — the extra
lines silently disappear and everything else keeps rendering.
`CLAUDE_VISOR_NO_TRANSCRIPT=1` turns all of this off explicitly.

## The agent panel

```
◐ Explore [haiku] ██░░░░ 34% │ 12.4k │ 2m15s
◐ Bash ────── n/a │ 0.8k │ 0m41s
✓ code-reviewer [sonnet] ████░░ 71% │ 48.1k │ 6m02s
```

Each subagent and teammate row has: an icon that shows its status, the agent
type (or a teammate's name), the model, a context gauge on the same scale as the
main gauge, the number of tokens in use, and the time taken. An agent with no
model yet shows n/a. Other rows in the panel, such as background bash tasks and
workflows, keep Claude Code's own look.

While an agent is running, its row also shows the tool it is using at this
moment (`│ ◐ Read auth.ts` at the end of the row). The mod sees each tool call
of the agent as it starts and ends, so nothing is read from disk for it. The
tool is the first thing dropped on narrow panels, and a finished agent shows the
plain row.

The rows come from the plugin's hooks module (`hooks/register.ts`), which draws
Claude Code's `AgentRow` component. The same rows show in the terminal, the
desktop app and VS Code.

## Requirements

- Claude Code 2.1.332 or newer (the version the agent rows were tested on)
- macOS (Apple silicon or Intel) or Linux x64
- A Nerd Font for the default glyphs; see `CLAUDE_VISOR_ASCII` below if you
  don't have one

## Install

```
/plugin marketplace add shaho/claude-visor
/plugin install claude-visor@claude-visor
/claude-visor:setup
```

The setup command downloads the binary executable file for your specific OS type
from the release page on GitHub based on the plugin version. The setup command
validates the file with the checksums in the plugin and then moves it to the
plugin data directory in an atomic move process. The command first creates a
backup of the `~/.claude/settings.json` with the timestamp and prints it out
along with the statusLine entry.

The agent panel needs no setup: it comes with the plugin's mod, which Claude
Code loads when the plugin is on.

## Theming

Everything the HUD draws — colors, glyphs, segment order and visibility, on all
three surfaces — can be themed from a JSON config. No config means the exact
default look; a broken config never breaks the line, because every invalid field
falls back to its default individually.

![The five built-in presets](presets.png)

Five presets ship in the binary: `nord`, `gruvbox`, `tokyo-night`, `rose-pine`,
and `minimal` (monochrome except the critical state). Pick one by writing the
global config:

```json
// ~/.claude/claude-visor/config.json
{ "theme": "nord" }
```

Anything else in the file is a sparse override on top of the preset. A
project-local `.claude/claude-visor.json` merges over the global file, and
`CLAUDE_VISOR_THEME=<name>` (or `off`) beats both without touching files. Own
themes go in `~/.claude/claude-visor/themes/<name>.json`; start one with:

```
claude-visor theme nord > ~/.claude/claude-visor/themes/mine.json
```

The easiest way in is `/claude-visor:configure` — an interview that edits the
config for you and uses your live statusline as the preview. To check a config
by hand, `claude-visor check <file>` prints one `warn:` line per field that
would be ignored; silence means clean.

## Commands

- `/claude-visor:setup` sets up the binary and initializes the status line.
- `/claude-visor:configure` themes the HUD through an interview: pick a base
  preset, tweak colors/glyphs/segments, watch the live statusline change, keep
  or revert. Backs up your config before the first change.
- `/claude-visor:doctor` identifies the reasons behind the blank HUD in this
  sequence: version of Claude Code, version of binary, path of the settings
  file, workspace trust, disableAllHooks, kill switch, and whether the session
  transcript is readable (the source of the tool/todo lines). It states the
  first issue and how to resolve it. Theme configs are checked last and never
  fail doctor — warnings print verbatim, since a broken theme can only restyle
  the HUD, not blank it.
- `/claude-visor:uninstall` deletes the statusLine entry (back it up before
  that) and then informs you to complete it with
  `/plugin uninstall claude-visor`.

## Updates

Only `/plugin update claude-visor` ever triggers an update. A session-start hook
compares the plugin version to the binary that has been installed and
reinstalls, if and only if they don't match, and therefore subsequent sessions
converge on a valid binary for that plugin. At most once a day, the same hook
contacts GitHub to check for the existence of a new version of the plugin,
displaying the dim if a newer version does exist. The statusline only consults a
file with a special marker, which is guaranteed by a test for network traffic
anywhere in the sourcecode.

## Constrained environments

Truecolor palette reduces to 256 and further down to 16, based on `COLORTERM`
and `TERM`. `NO_COLOR` disables all escape sequences but preserves text and
characters. ASCII mode converts all non-ASCII characters to normal characters.

```
Fable 5 high = | [###----] 43%/200k | 5h 62% ^7% ~2h14m | git main claude-visor | $4.12
```

| Variable                       | Effect                                                         |
| ------------------------------ | -------------------------------------------------------------- |
| `CLAUDE_VISOR_DISABLE=1`       | Draw nothing: no status line, and Claude Code's own agent rows |
| `CLAUDE_VISOR_NO_TRANSCRIPT=1` | Pure v0 output: no tool/todo lines, no agent tool fragments    |
| `CLAUDE_VISOR_ASCII=1`         | Plain-text glyphs: `[####----]` bars, `^`/`v` deltas           |
| `CLAUDE_VISOR_THEME`           | `off` disables theming; `<name>` forces that theme, no file    |
| `NO_COLOR`                     | No color escapes; layout and glyphs unchanged                  |

## Development

```
bun install
bun run test           # the binary's tests (tests/*.spec.ts)
bun run test:mod       # the mod's tests (hooks/*.test.tsx), run by Claude Code
bunx tsc --noEmit
bun run build          # compiles the three release targets into dist/
```

The binary reads one JSON payload from stdin and writes the status line to
stdout, so it is testable by piping fixtures:

```
cat tests/fixtures/main-full.json | bun src/index.ts
```

To try a change to the mod in a live session, start Claude Code with
`claude --plugin-dir .` from the repo.

Releases are tag-driven: pushing `vX.Y.Z` builds all three platforms, signs the
macOS binaries, publishes tarballs with a `SHA256SUMS` file, and fails if the
version pins don't match the tag.

## License

MIT
