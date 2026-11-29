// Hosted, stateless, read-only MCP server (Streamable HTTP, JSON responses) served by the
// landing page at /mcp. It cannot run builds (those need the user's own Docker); it teaches a
// coding agent exactly how to drive the ebl CLI through the agent's own shell. It never
// receives secrets: tools reference environment variable names, not values.

import { COMMANDS, INSTALL, PLAYBOOK, TROUBLESHOOTING } from "./ebl-knowledge.ts";

export const SERVER_VERSION = "1.0.0";
export const SUPPORTED_PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];

const INSTRUCTIONS = `ebl (expo-builder-local) builds a managed Expo project into a signed Android APK/AAB inside a disposable Docker container on the user's own machine. This hosted server only provides knowledge and exact commands; YOU run them in your shell.
Start with ebl_playbook, then ebl_build_command to get the exact command for the user's request. Builds take minutes: run in the background and poll. Never put secrets on the command line; use the documented environment variables.`;

type Json = Record<string, unknown>;
class ToolError extends Error {}

const text = (body: unknown, isError = false) => ({
  content: [{ type: "text", text: typeof body === "string" ? body : JSON.stringify(body, null, 2) }],
  isError,
});

function str(args: Json, key: string, required = false, allowDash = false): string | undefined {
  const v = args?.[key];
  if (v === undefined || v === null || v === "") {
    if (required) throw new ToolError(`Missing required argument "${key}".`);
    return undefined;
  }
  if (typeof v !== "string") throw new ToolError(`Argument "${key}" must be a string.`);
  if (/[\0\r\n]/.test(v)) throw new ToolError(`Argument "${key}" contains an invalid character.`);
  if (!allowDash && v.startsWith("-")) throw new ToolError(`Argument "${key}" must not start with "-".`);
  return v;
}
function oneOf(args: Json, key: string, allowed: string[]): string | undefined {
  const v = str(args, key);
  if (v !== undefined && !allowed.includes(v)) throw new ToolError(`Argument "${key}" must be one of: ${allowed.join(", ")}.`);
  return v;
}

/** Quote one argument for the target shell. */
export function quote(arg: string, shell: "posix" | "windows"): string {
  // Keep a leading ~/ unquoted so the shell still expands it to the home directory.
  if (shell === "posix" && arg.startsWith("~/") && arg.length > 2) return "~/" + quote(arg.slice(2), shell);
  if (/^[A-Za-z0-9_@%+=:,./-]+$/.test(arg)) return arg;
  if (shell === "windows") return `"${arg.replace(/"/g, '""')}"`;
  return `'${arg.replace(/'/g, `'\\''`)}'`;
}

const commandNames = COMMANDS.map((c) => c.name);

interface Tool {
  name: string;
  description: string;
  inputSchema: Json;
  annotations: Json;
  run: (args: Json) => unknown;
}
const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

export const TOOLS: Tool[] = [
  {
    name: "ebl_playbook",
    description: "Step by step playbook for building an Expo app with ebl as a coding agent with a shell. Read this first.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "ebl playbook", ...RO },
    run: () => text(PLAYBOOK),
  },
  {
    name: "ebl_install",
    description: "Exact commands to install the ebl CLI on Debian/Ubuntu, any Linux, or Windows.",
    inputSchema: {
      type: "object",
      properties: { os: { type: "string", enum: ["debian", "linux", "windows"], description: "Default: all of them." } },
      additionalProperties: false,
    },
    annotations: { title: "ebl install", ...RO },
    run: (a) => {
      const os = oneOf(a, "os", Object.keys(INSTALL));
      return text(os ? INSTALL[os] : Object.entries(INSTALL).map(([k, v]) => `# ${k}\n${v}`).join("\n\n"));
    },
  },
  {
    name: "ebl_command_reference",
    description: "Usage, every flag and notes for one ebl command, or a compact list of all commands.",
    inputSchema: {
      type: "object",
      properties: { command: { type: "string", enum: commandNames, description: "Omit for the list of all commands." } },
      additionalProperties: false,
    },
    annotations: { title: "ebl command reference", ...RO },
    run: (a) => {
      const c = oneOf(a, "command", commandNames);
      if (!c) return text(COMMANDS.map((d) => `${d.usage}\n  ${d.summary}`).join("\n\n"));
      return text(COMMANDS.find((d) => d.name === c));
    },
  },
  {
    name: "ebl_build_command",
    description:
      "Compose the exact `ebl build` shell command for a request, plus the environment variables the user must set, how to run it in the background, and the JSON result shape. Does not run anything and never takes secrets.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Expo project root (default: .)." },
        prod: { type: "boolean", description: "AAB + production profile." },
        artifact: { type: "string", enum: ["apk", "aab"] },
        profile: { type: "string", description: "eas.json profile." },
        engine: { type: "string", enum: ["auto", "gradle", "eas"], description: "gradle needs no Expo account." },
        release: { type: "boolean", description: "Sign with a real keystore (needs keystore + key_alias)." },
        keystore: { type: "string", description: "Path to the .jks/.keystore." },
        key_alias: { type: "string" },
        shell: { type: "string", enum: ["posix", "windows"], description: "Quoting style. Default posix." },
      },
      additionalProperties: false,
    },
    annotations: { title: "Compose ebl build command", ...RO },
    run: (a) => {
      const shell = (oneOf(a, "shell", ["posix", "windows"]) ?? "posix") as "posix" | "windows";
      const path = str(a, "path") ?? ".";
      const artifact = oneOf(a, "artifact", ["apk", "aab"]);
      const engine = oneOf(a, "engine", ["auto", "gradle", "eas"]);
      const profile = str(a, "profile");
      const keystore = str(a, "keystore");
      const alias = str(a, "key_alias");
      const release = a?.release === true;
      if (release && (!keystore || !alias)) throw new ToolError('release:true requires both "keystore" and "key_alias".');

      const argv = ["ebl", "build", path, "--json"];
      if (a?.prod === true) argv.push("--prod");
      if (artifact) argv.push("--artifact", artifact);
      if (profile) argv.push("--profile", profile);
      if (engine) argv.push("--engine", engine);
      if (release) argv.push("--release", "--keystore", keystore!, "--key-alias", alias!);

      const env: Record<string, string> = {};
      const needsToken = (engine ?? "eas") === "eas" || engine === "auto";
      if (needsToken) env.EXPO_TOKEN = "Expo access token (required by the eas engine; optional for auto). Not needed with engine=gradle.";
      if (release) {
        env.EXPO_BUILDER_STORE_PASSWORD = "Keystore password.";
        env.EXPO_BUILDER_KEY_PASSWORD = "Key password (defaults to the store password if unset).";
      }
      const cmd = argv.map((x) => quote(x, shell)).join(" ");
      return text({
        command: cmd,
        run_in_background:
          shell === "windows"
            ? `Start-Process -NoNewWindow -FilePath ebl -ArgumentList '${argv.slice(1).map((x) => quote(x, shell)).join(" ").replace(/'/g, "''")}' -RedirectStandardOutput $env:TEMP\\ebl-result.json -RedirectStandardError $env:TEMP\\ebl-build.log`
            : `${cmd} > /tmp/ebl-result.json 2> /tmp/ebl-build.log &`,
        environment_variables_user_must_set: env,
        notes: [
          "Builds take 5 to 20+ minutes; poll the log file and the process, do not block on one call.",
          "With --json the process never prompts; missing credentials fail fast with a JSON error.",
          "Cancel with SIGINT (same as Ctrl-C); exit code 130.",
          "First ever run also needs `ebl setup` (pulls the runner image, several GB).",
          "Output lands in <project>/ebl_builds/v<version>-build<n>/.",
        ],
        result_schema: {
          success: '{"success":true,"artifactPath":"...","sizeBytes":0,"versionName":"","versionCode":"","applicationId":"","engine":"","buildNumber":"","durationSeconds":0,"gitCommit":"","gitBranch":"","sha256":""}',
          failure: '{"success":false,"error":"...","durationSeconds":0}',
          cancelled: '{"success":false,"cancelled":true,"durationSeconds":0}',
        },
      });
    },
  },
  {
    name: "ebl_troubleshoot",
    description: "Look up a fix for a symptom or error message (matches against known ebl problems).",
    inputSchema: {
      type: "object",
      properties: { symptom: { type: "string", description: "Error text or short description." } },
      required: ["symptom"],
      additionalProperties: false,
    },
    annotations: { title: "ebl troubleshoot", ...RO },
    run: (a) => {
      const q = (str(a, "symptom", true, true) as string).toLowerCase();
      const words = q.split(/[^a-z0-9_.-]+/).filter((w) => w.length > 2);
      const scored = TROUBLESHOOTING.map((t) => ({
        t,
        score: words.reduce((n, w) => n + (t.keywords.some((k) => k.includes(w) || w.includes(k)) ? 2 : 0) + (t.symptom.toLowerCase().includes(w) ? 1 : 0), 0),
      }))
        .filter((x) => x.score > 0)
        .sort((x, y) => y.score - x.score)
        .slice(0, 3);
      if (!scored.length) return text("No known match. Run `ebl build` again with `--logs` for the raw log, and see https://github.com/41vi4p/expo-builder-local/issues.");
      return text(scored.map(({ t }) => `${t.symptom}\n  Fix: ${t.fix}`).join("\n\n"));
    },
  },
  {
    name: "ebl_clean_plan",
    description: "Explain what `ebl clean` variants remove and the exact command for the user's goal. Does not run anything.",
    inputSchema: {
      type: "object",
      properties: {
        goal: { type: "string", enum: ["containers", "free-space", "everything-including-gui-data"], description: "How aggressive to be." },
      },
      required: ["goal"],
      additionalProperties: false,
    },
    annotations: { title: "ebl clean plan", ...RO },
    run: (a) => {
      const g = oneOf(a, "goal", ["containers", "free-space", "everything-including-gui-data"]);
      const plans: Record<string, unknown> = {
        containers: { command: "ebl clean", removes: ["stopped ebl build containers"] },
        "free-space": {
          command: "ebl clean --all",
          removes: ["GUI containers and ebl-network", "Gradle and npm cache volumes", "every ebl image of every version", "dangling images (asks first; add -y to accept)"],
          keeps: ["GUI build history and keystores"],
          warning: "The next build re-pulls the multi GB runner image. Confirm with the user first.",
        },
        "everything-including-gui-data": {
          command: "ebl clean --all --include-gui-data",
          removes: ["everything above", "the GUI data volume: build history, saved keystores and tokens (irreversible, asks first)"],
          warning: "Destructive and irreversible. Get explicit user confirmation.",
        },
      };
      return text(plans[g!]);
    },
  },
];
const TOOL_MAP = new Map(TOOLS.map((t) => [t.name, t]));

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Json };
export type RpcResponse = { jsonrpc: "2.0"; id: string | number | null; result?: unknown; error?: { code: number; message: string } };

const ok = (id: Rpc["id"], result: unknown): RpcResponse => ({ jsonrpc: "2.0", id: id ?? null, result });
const err = (id: Rpc["id"], code: number, message: string): RpcResponse => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** Handle one JSON-RPC message. Returns null for notifications / responses (no reply). */
export function handleRpc(msg: unknown): RpcResponse | null {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) return err(null, -32600, "Invalid Request");
  const { id, method, params } = msg as Rpc;
  const isRequest = id !== undefined && id !== null;
  if (typeof method !== "string") return isRequest ? err(id, -32600, "Invalid Request") : null;

  switch (method) {
    case "initialize": {
      const asked = (params as Json | undefined)?.protocolVersion as string | undefined;
      return ok(id, {
        protocolVersion: asked && SUPPORTED_PROTOCOLS.includes(asked) ? asked : SUPPORTED_PROTOCOLS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "ebl-docs", title: "expo-builder-local", version: SERVER_VERSION },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return isRequest ? ok(id, {}) : null;
    case "tools/list":
      return ok(id, { tools: TOOLS.map(({ name, description, inputSchema, annotations }) => ({ name, description, inputSchema, annotations })) });
    case "tools/call": {
      const tool = TOOL_MAP.get(String((params as Json | undefined)?.name));
      if (!tool) return err(id, -32602, `Unknown tool: ${(params as Json | undefined)?.name}`);
      try {
        return ok(id, tool.run(((params as Json).arguments as Json) ?? {}));
      } catch (e) {
        return ok(id, text(e instanceof ToolError ? e.message : `Unexpected error: ${(e as Error)?.message ?? e}`, true));
      }
    }
    default:
      return isRequest ? err(id, -32601, `Method not found: ${method}`) : null;
  }
}
