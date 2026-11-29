export type Os = "posix" | "windows";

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
  /** Where the snippet goes / what to run it in, shown as the code block's label. */
  label: string;
  code: string;
}

export interface Agent {
  id: AgentId;
  name: string;
  note?: string;
  snippets: (os: Os) => AgentSnippet[];
}

export const MCP_FILE = "ebl-mcp.mjs";

/** The tools the server exposes, mirrored on the home page and the docs page. */
export const MCP_TOOLS = [
  { name: "ebl_build_start", body: "Start a background build (APK/AAB, debug or release-signed). Returns a job id." },
  { name: "ebl_build_status", body: "State, elapsed time, final result (artifact path, size, SHA-256) and recent log lines." },
  { name: "ebl_build_logs", body: "Last N log lines of a build, for diagnosing failures." },
  { name: "ebl_build_cancel", body: "Cancel a running build (same as Ctrl-C)." },
  { name: "ebl_build_list", body: "All build jobs started in this session." },
  { name: "ebl_create", body: "Scaffold a brand-new Expo app." },
  { name: "ebl_setup", body: "One-time: verify Docker and pull the runner image." },
  { name: "ebl_update", body: "Force-refresh the runner image (and GUI images if you have them)." },
  { name: "ebl_clean", body: "Free disk space: stopped containers, and with all: caches + every old image version." },
  { name: "ebl_stop", body: "Stop the optional GUI containers." },
  { name: "ebl_version / ebl_help", body: "Check the CLI is installed; show any subcommand's flags." },
];

/** Where the server file lives on the user's machine, in the form each context needs. */
const FILE = {
  posix: { shell: `~/.ebl/${MCP_FILE}`, env: `$HOME/.ebl/${MCP_FILE}` },
  windows: { shell: `$env:USERPROFILE\\.ebl\\${MCP_FILE}`, env: `%USERPROFILE%\\.ebl\\${MCP_FILE}` },
};

export function installSnippet(os: Os, origin: string): AgentSnippet {
  if (os === "windows") {
    return {
      label: "powershell: download the server (once)",
      code: `New-Item -ItemType Directory -Force "$env:USERPROFILE\\.ebl" | Out-Null\nirm ${origin}/${MCP_FILE} -OutFile "$env:USERPROFILE\\.ebl\\${MCP_FILE}"`,
    };
  }
  return {
    label: "bash: download the server (once)",
    code: `curl -fsSL --create-dirs ${origin}/${MCP_FILE} -o ~/.ebl/${MCP_FILE}`,
  };
}

/** command + args that JSON/TOML config files can use with no hand-edited paths. */
function launcher(os: Os): { command: string; args: string[] } {
  return os === "windows"
    ? { command: "cmd", args: ["/c", "node", FILE.windows.env] }
    : { command: "sh", args: ["-c", `exec node "${FILE.posix.env}"`] };
}

const json = (v: unknown) => JSON.stringify(v, null, 2);

function mcpServersJson(os: Os, extra: Record<string, unknown> = {}) {
  const { command, args } = launcher(os);
  return json({ mcpServers: { ebl: { ...extra, command, args } } });
}

export const AGENTS: Agent[] = [
  {
    id: "claude-code",
    name: "Claude Code",
    snippets: (os) => [
      {
        label: os === "windows" ? "powershell" : "bash",
        code: `claude mcp add ebl --scope user -- node ${FILE[os].shell}`,
      },
    ],
  },
  {
    id: "opencode",
    name: "OpenCode",
    snippets: (os) => {
      const { command, args } = launcher(os);
      return [
        {
          label: os === "windows" ? "%USERPROFILE%\\.config\\opencode\\opencode.json" : "~/.config/opencode/opencode.json",
          code: json({
            $schema: "https://opencode.ai/config.json",
            mcp: { ebl: { type: "local", command: [command, ...args], enabled: true } },
          }),
        },
      ];
    },
  },
  {
    id: "codex",
    name: "Codex CLI",
    snippets: (os) => {
      const { command, args } = launcher(os);
      return [
        { label: os === "windows" ? "powershell" : "bash", code: `codex mcp add ebl -- node ${FILE[os].shell}` },
        {
          label: "…or ~/.codex/config.toml",
          code: `[mcp_servers.ebl]\ncommand = ${JSON.stringify(command)}\nargs = ${JSON.stringify(args)}`,
        },
      ];
    },
  },
  {
    id: "gemini",
    name: "Gemini CLI",
    snippets: (os) => [
      { label: os === "windows" ? "powershell" : "bash", code: `gemini mcp add --scope user ebl node ${FILE[os].shell}` },
      { label: "…or ~/.gemini/settings.json", code: mcpServersJson(os) },
    ],
  },
  {
    id: "cursor",
    name: "Cursor",
    snippets: (os) => [{ label: "~/.cursor/mcp.json (or .cursor/mcp.json in a project)", code: mcpServersJson(os) }],
  },
  {
    id: "vscode",
    name: "VS Code",
    note: "GitHub Copilot agent mode.",
    snippets: (os) => {
      const { command, args } = launcher(os);
      return [{ label: ".vscode/mcp.json", code: json({ servers: { ebl: { type: "stdio", command, args } } }) }];
    },
  },
  {
    id: "windsurf",
    name: "Windsurf",
    snippets: (os) => [{ label: "~/.codeium/windsurf/mcp_config.json", code: mcpServersJson(os) }],
  },
  {
    id: "claude-desktop",
    name: "Claude Desktop",
    snippets: (os) => [
      {
        label:
          os === "windows"
            ? "%APPDATA%\\Claude\\claude_desktop_config.json"
            : "~/Library/Application Support/Claude/claude_desktop_config.json (macOS) · ~/.config/Claude/claude_desktop_config.json (Linux)",
        code: mcpServersJson(os),
      },
    ],
  },
  {
    id: "other",
    name: "Other",
    note: "Any MCP client that can launch a stdio server.",
    snippets: (os) => [
      { label: "command", code: `node ${FILE[os].shell}` },
      { label: "or, as a generic mcpServers entry", code: mcpServersJson(os) },
    ],
  },
];
