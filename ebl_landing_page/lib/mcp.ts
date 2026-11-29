export type AgentId =
  | "claude-code"
  | "opencode"
  | "codex"
  | "gemini"
  | "cursor"
  | "vscode"
  | "windsurf"
  | "claude-desktop"
  | "other";

export interface AgentSnippet {
  /** Where the snippet goes or what to run it in, shown as the code block's label. */
  label: string;
  code: string;
}

export interface Agent {
  id: AgentId;
  name: string;
  note?: string;
  /** How to add the hosted server (the site's /mcp URL) to this agent. */
  hosted: (url: string) => AgentSnippet[];
}

const json = (v: unknown) => JSON.stringify(v, null, 2);

export const AGENTS: Agent[] = [
  {
    id: "claude-code",
    name: "Claude Code",
    hosted: (url) => [{ label: "terminal", code: `claude mcp add --transport http --scope user ebl ${url}` }],
  },
  {
    id: "opencode",
    name: "OpenCode",
    hosted: (url) => [
      {
        label: "~/.config/opencode/opencode.json",
        code: json({ $schema: "https://opencode.ai/config.json", mcp: { ebl: { type: "remote", url, enabled: true } } }),
      },
    ],
  },
  {
    id: "codex",
    name: "Codex CLI",
    hosted: (url) => [{ label: "~/.codex/config.toml", code: `[mcp_servers.ebl]\nurl = ${JSON.stringify(url)}` }],
  },
  {
    id: "gemini",
    name: "Gemini CLI",
    hosted: (url) => [
      { label: "terminal", code: `gemini mcp add --transport http --scope user ebl ${url}` },
      { label: "or ~/.gemini/settings.json", code: json({ mcpServers: { ebl: { httpUrl: url } } }) },
    ],
  },
  {
    id: "cursor",
    name: "Cursor",
    hosted: (url) => [{ label: "~/.cursor/mcp.json (or .cursor/mcp.json in a project)", code: json({ mcpServers: { ebl: { url } } }) }],
  },
  {
    id: "vscode",
    name: "VS Code",
    note: "GitHub Copilot agent mode",
    hosted: (url) => [{ label: ".vscode/mcp.json", code: json({ servers: { ebl: { type: "http", url } } }) }],
  },
  {
    id: "windsurf",
    name: "Windsurf",
    hosted: (url) => [{ label: "~/.codeium/windsurf/mcp_config.json", code: json({ mcpServers: { ebl: { serverUrl: url } } }) }],
  },
  {
    id: "claude-desktop",
    name: "Claude Desktop",
    hosted: (url) => [
      { label: "Settings > Connectors > Add custom connector", code: url },
      { label: "or claude_desktop_config.json (needs Node.js)", code: json({ mcpServers: { ebl: { command: "npx", args: ["-y", "mcp-remote", url] } } }) },
    ],
  },
  {
    id: "other",
    name: "Other",
    note: "any MCP client that supports Streamable HTTP",
    hosted: (url) => [
      { label: "Server URL", code: url },
      { label: "or as a generic entry", code: json({ mcpServers: { ebl: { type: "http", url } } }) },
    ],
  },
];

/** Tools of the hosted server: read only knowledge and exact commands. */
export const HOSTED_TOOLS = [
  { name: "ebl_playbook", body: "Step by step guide to building an Expo app with ebl from an agent's shell." },
  { name: "ebl_build_command", body: "Composes the exact, shell-safe `ebl build` command, the env vars to set and how to run it in the background." },
  { name: "ebl_command_reference", body: "Usage and every flag for any ebl command." },
  { name: "ebl_install", body: "Install commands for Debian/Ubuntu, any Linux, or Windows." },
  { name: "ebl_troubleshoot", body: "Looks up the fix for an error or symptom." },
  { name: "ebl_clean_plan", body: "What each `ebl clean` variant removes, and the right command for freeing space." },
];

/** Extra tools of the optional local server, which executes the CLI for the agent. */
export const MCP_TOOLS = [
  { name: "ebl_build_start", body: "Start a background build (APK/AAB, debug or release signed). Returns a job id." },
  { name: "ebl_build_status", body: "State, elapsed time, final result (artifact path, size, SHA-256) and recent log lines." },
  { name: "ebl_build_logs", body: "Last N log lines of a build, for diagnosing failures." },
  { name: "ebl_build_cancel", body: "Cancel a running build (same as Ctrl-C)." },
  { name: "ebl_build_list", body: "All build jobs started in this session." },
  { name: "ebl_create", body: "Scaffold a brand new Expo app." },
  { name: "ebl_setup", body: "One time: verify Docker and pull the runner image." },
  { name: "ebl_update", body: "Force refresh the runner image (and GUI images if you have them)." },
  { name: "ebl_clean", body: "Free disk space: stopped containers, and with all: caches and every old image version." },
  { name: "ebl_stop", body: "Stop the optional GUI containers." },
  { name: "ebl_version / ebl_help", body: "Check the CLI is installed; show any subcommand's flags." },
];
