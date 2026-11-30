#!/usr/bin/env node
// ebl-mcp, a Model Context Protocol (stdio) server that lets a coding agent drive the
// `ebl` (expo-builder-local) CLI. Zero dependencies, single file, Node >= 18.
//
//   node ebl-mcp.mjs                 # speaks MCP over stdin/stdout
//   EBL_BIN=/path/to/ebl node ...    # use a specific ebl binary (default: "ebl" on PATH)
//
// Design notes:
//  * Commands run with spawn() + an argv array (never a shell), and every
//    user-supplied value is rejected if it starts with "-" (no flag injection).
//  * Secrets (Expo token, keystore passwords) go to the CLI through environment
//    variables, never argv, and are redacted from anything returned to the agent.
//  * stdin of the child is closed, so an interactive prompt can never hang a call.
//  * Builds are background jobs (they take minutes, longer than most MCP clients
//    wait for a single tool call): start -> poll status/logs -> optionally cancel.
//  * Interactive commands (`ebl config`, `ebl start --gui`) are intentionally not exposed.

import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { createInterface } from "node:readline";

const SERVER_VERSION = "1.0.0";
const SUPPORTED_PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const EBL_BIN = process.env.EBL_BIN || "ebl";
const MAX_LOG_LINES = 2000;
const MAX_OUTPUT_CHARS = 60_000;

const INSTRUCTIONS = `Drives the ebl CLI (expo-builder-local): builds a managed Expo project into a signed Android APK/AAB inside a disposable Docker container, entirely on this machine.
Typical flow: ebl_version (is it installed?) -> ebl_setup (once: Docker + runner image) -> ebl_build_start {path} -> poll ebl_build_status until state is "succeeded" or "failed" (use ebl_build_logs for detail on failures) -> the result's artifact path/size/sha256 is in status.result.
Builds take minutes; never wait inside one call; poll instead. Debug-signed by default; pass release:true + keystore + key_alias (+ store_password/key_password) for Play-Store-ready output.
Not exposed because they are interactive: "ebl config" and "ebl start --gui". Ask the user to run those in a terminal.`;

// ---------------------------------------------------------------- helpers

/** Values that must never reach the agent, collected as they're supplied. */
const secrets = new Set();
function registerSecret(v) {
  if (typeof v === "string" && v.length >= 4) secrets.add(v);
}
function redact(text) {
  let out = text;
  for (const s of secrets) out = out.split(s).join("***");
  return out;
}
function clip(text) {
  return text.length > MAX_OUTPUT_CHARS ? "...[truncated]\n" + text.slice(-MAX_OUTPUT_CHARS) : text;
}
const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]/g;
const stripAnsi = (s) => s.replace(ANSI, "");

class ToolError extends Error {}

function str(args, key, { required = false, allowDash = false } = {}) {
  const v = args?.[key];
  if (v === undefined || v === null || v === "") {
    if (required) throw new ToolError(`Missing required argument "${key}".`);
    return undefined;
  }
  if (typeof v !== "string") throw new ToolError(`Argument "${key}" must be a string.`);
  if (v.includes("\0")) throw new ToolError(`Argument "${key}" contains an invalid character.`);
  if (!allowDash && v.startsWith("-")) {
    throw new ToolError(`Argument "${key}" must not start with "-" (got "${v.slice(0, 20)}").`);
  }
  return v;
}
function oneOf(args, key, allowed) {
  const v = str(args, key);
  if (v !== undefined && !allowed.includes(v)) {
    throw new ToolError(`Argument "${key}" must be one of: ${allowed.join(", ")}.`);
  }
  return v;
}
const bool = (args, key) => args?.[key] === true;

function eblMissing(err) {
  return new ToolError(
    `Could not run "${EBL_BIN}" (${err.code || err.message}). Install the ebl CLI first (see the Download page on the ebl site ` +
      `(APT repo, install.sh, Arch PKGBUILD or Windows installer), or set EBL_BIN to its full path.`,
  );
}

/** Run ebl to completion (bounded by timeoutMs) and return {code, output}. */
function runEbl(args, { env = {}, timeoutMs = 10 * 60_000, cwd } = {}) {
  return new Promise((resolvePromise, reject) => {
    let child;
    try {
      child = spawn(EBL_BIN, args, {
        stdio: ["ignore", "pipe", "pipe"],
        env: { ...process.env, ...env, NO_COLOR: "1" },
        windowsHide: true,
        cwd,
      });
    } catch (err) {
      reject(eblMissing(err));
      return;
    }
    let out = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGINT");
      setTimeout(() => child.kill("SIGKILL"), 5000).unref();
    }, timeoutMs);
    const take = (d) => {
      out += d.toString("utf8");
      if (out.length > MAX_OUTPUT_CHARS * 2) out = out.slice(-MAX_OUTPUT_CHARS);
    };
    child.stdout.on("data", take);
    child.stderr.on("data", take);
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err.code === "ENOENT" ? eblMissing(err) : new ToolError(String(err.message)));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolvePromise({ code: code ?? -1, timedOut, output: clip(redact(stripAnsi(out))).trim() });
    });
  });
}

function text(body, isError = false) {
  return { content: [{ type: "text", text: typeof body === "string" ? body : JSON.stringify(body, null, 2) }], isError };
}
function commandResult(label, r) {
  const status = r.timedOut ? "timed out" : r.code === 0 ? "ok" : `failed (exit ${r.code})`;
  return text(`${label}: ${status}\n\n${r.output}`, r.timedOut || r.code !== 0);
}

// ---------------------------------------------------------------- build jobs

const jobs = new Map();

function startBuild(args) {
  const path = resolve(str(args, "path", { allowDash: false }) ?? ".");
  const artifact = oneOf(args, "artifact", ["apk", "aab"]);
  const engine = oneOf(args, "engine", ["auto", "gradle", "eas"]);
  const profile = str(args, "profile");
  const keystore = str(args, "keystore");
  const keyAlias = str(args, "key_alias");
  const runnerImage = str(args, "runner_image");
  const release = bool(args, "release");
  if (release && (!keystore || !keyAlias)) {
    throw new ToolError('release:true requires both "keystore" (path to a .jks/.keystore) and "key_alias".');
  }
  // The keystore is bind mounted into the build container, which runs the project's own
  // (untrusted) code, so an agent must not be able to point it at ~/.ssh/id_ed25519 and
  // the like. Only genuine keystore file types are accepted (the CLI re-checks size/type).
  if (release && !/\.(jks|keystore|p12|pfx|bks|pkcs12)$/i.test(keystore)) {
    throw new ToolError("keystore must be a .jks, .keystore, .p12, .pfx, .bks or .pkcs12 file.");
  }

  const argv = ["build", path, "--json"];
  if (bool(args, "prod")) argv.push("--prod");
  if (artifact) argv.push("--artifact", artifact);
  if (profile) argv.push("--profile", profile);
  if (engine) argv.push("--engine", engine);
  if (release) argv.push("--release", "--keystore", resolve(keystore), "--key-alias", keyAlias);
  if (runnerImage) argv.push("--runner-image", runnerImage);

  const env = {};
  const expoToken = str(args, "expo_token");
  const storePw = str(args, "store_password", { allowDash: true });
  const keyPw = str(args, "key_password", { allowDash: true });
  if (expoToken) env.EXPO_TOKEN = expoToken;
  if (storePw) env.EXPO_BUILDER_STORE_PASSWORD = storePw;
  if (keyPw) env.EXPO_BUILDER_KEY_PASSWORD = keyPw;
  [expoToken, storePw, keyPw].forEach(registerSecret);

  for (const j of jobs.values()) {
    if (j.state === "running" && j.path === path) {
      throw new ToolError(`A build for ${path} is already running (job ${j.id}). Poll it with ebl_build_status.`);
    }
  }

  const job = {
    id: randomUUID().slice(0, 8),
    path,
    state: "running",
    startedAt: Date.now(),
    endedAt: null,
    exitCode: null,
    lines: [],
    stdout: "",
    result: null,
    proc: null,
  };
  const pushLines = (chunk, isStdout) => {
    const t = stripAnsi(chunk.toString("utf8"));
    if (isStdout) job.stdout += t;
    for (const line of t.split(/\r?\n|\r/)) {
      if (line.trim()) job.lines.push(line);
    }
    if (job.lines.length > MAX_LOG_LINES) job.lines.splice(0, job.lines.length - MAX_LOG_LINES);
  };

  let child;
  try {
    child = spawn(EBL_BIN, argv, {
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, ...env, NO_COLOR: "1" },
      windowsHide: true,
    });
  } catch (err) {
    throw eblMissing(err);
  }
  job.proc = child;
  child.stdout.on("data", (d) => pushLines(d, true));
  child.stderr.on("data", (d) => pushLines(d, false));
  child.on("error", (err) => {
    job.state = "failed";
    job.endedAt = Date.now();
    job.lines.push(err.code === "ENOENT" ? eblMissing(err).message : String(err.message));
  });
  child.on("close", (code, signal) => {
    job.exitCode = code;
    job.endedAt = Date.now();
    const jsonLine = job.stdout.split(/\r?\n/).reverse().find((l) => l.trim().startsWith("{"));
    try {
      job.result = jsonLine ? JSON.parse(jsonLine) : null;
    } catch {
      job.result = null;
    }
    if (job.state === "cancelling") job.state = "cancelled";
    else if (job.state === "running") job.state = code === 0 && job.result?.success !== false ? "succeeded" : "failed";
    if (signal && job.state === "failed") job.lines.push(`(terminated by ${signal})`);
  });

  jobs.set(job.id, job);
  return job;
}

function getJob(args) {
  const id = str(args, "job_id", { required: true });
  const job = jobs.get(id);
  if (!job) throw new ToolError(`No build job "${id}". Known jobs: ${[...jobs.keys()].join(", ") || "(none)"}.`);
  return job;
}
const tail = (job, n) => redact(job.lines.slice(-n).join("\n"));
function jobSummary(job, tailLines = 15) {
  return {
    job_id: job.id,
    path: job.path,
    state: job.state,
    elapsed_seconds: Math.round(((job.endedAt ?? Date.now()) - job.startedAt) / 1000),
    exit_code: job.exitCode,
    result: job.result,
    last_log_lines: tail(job, tailLines),
  };
}

// ---------------------------------------------------------------- tools

const COMMANDS = ["create", "build", "setup", "config", "start", "stop", "update", "clean", "completion"];
const RO = { readOnlyHint: true, openWorldHint: false };

const TOOLS = [
  {
    name: "ebl_version",
    description: "Report the installed ebl CLI version (also tells you whether ebl is installed at all).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "ebl version", ...RO },
    run: async () => commandResult("ebl --version", await runEbl(["--version"], { timeoutMs: 30_000 })),
  },
  {
    name: "ebl_help",
    description: "Show the CLI's own help for the top level or one subcommand (all flags and defaults).",
    inputSchema: {
      type: "object",
      properties: { command: { type: "string", enum: COMMANDS, description: "Subcommand; omit for top-level help." } },
      additionalProperties: false,
    },
    annotations: { title: "ebl help", ...RO },
    run: async (a) => {
      const c = oneOf(a, "command", COMMANDS);
      return commandResult("ebl help", await runEbl(c ? [c, "--help"] : ["--help"], { timeoutMs: 30_000 }));
    },
  },
  {
    name: "ebl_create",
    description:
      "Scaffold a brand-new Expo app named <name> inside directory <path> (like `ebl create . myapp` creates ./myapp). Runs create-expo-app on this machine; needs Node.js. Creates files.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Directory the new app's folder is created inside." },
        name: { type: "string", description: "App/folder name." },
        template: { type: "string", description: "Optional create-expo-app template name or npm package." },
      },
      required: ["path", "name"],
      additionalProperties: false,
    },
    annotations: { title: "Create Expo app", readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    run: async (a) => {
      const argv = ["create", resolve(str(a, "path", { required: true })), str(a, "name", { required: true })];
      const t = str(a, "template");
      if (t) argv.push("--template", t);
      return commandResult("ebl create", await runEbl(argv, { timeoutMs: 15 * 60_000 }));
    },
  },
  {
    name: "ebl_setup",
    description:
      "One-time setup: verify Docker is reachable and pull the runner image (~GBs on first run). Does not download the optional GUI images. Cannot install Docker non-interactively, so if Docker is missing, tell the user.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "ebl setup", readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    run: async () => commandResult("ebl setup", await runEbl(["setup"], { timeoutMs: 45 * 60_000 })),
  },
  {
    name: "ebl_build_start",
    description:
      "Start a background build of an Expo project into an APK/AAB. Returns a job_id immediately; poll ebl_build_status. Output lands in <project>/ebl_builds/v<version>-build<n>/. Debug-signed unless release:true.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Expo project root (default: current directory)." },
        prod: { type: "boolean", description: "Shortcut for artifact=aab + profile=production." },
        artifact: { type: "string", enum: ["apk", "aab"] },
        profile: { type: "string", description: "eas.json build profile." },
        engine: { type: "string", enum: ["auto", "gradle", "eas"], description: "gradle = fully offline; eas needs an Expo token." },
        release: { type: "boolean", description: "Sign with a real keystore (needs keystore + key_alias)." },
        keystore: { type: "string", description: "Path to a .jks/.keystore file (with release)." },
        key_alias: { type: "string", description: "Key alias (with release)." },
        store_password: { type: "string", description: "Keystore password (sent via env, redacted from output)." },
        key_password: { type: "string", description: "Key password; defaults to the store password." },
        expo_token: { type: "string", description: "Expo access token for the eas engine (sent via env). Omit to use the one saved by `ebl config`." },
        runner_image: { type: "string", description: "Override the runner image tag." },
      },
      additionalProperties: false,
    },
    annotations: { title: "Start build", readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    run: async (a) => {
      const job = startBuild(a);
      return text({ ...jobSummary(job, 0), next: "Poll ebl_build_status with this job_id every 15-30s." });
    },
  },
  {
    name: "ebl_build_status",
    description:
      'Status of a build job: state (running|succeeded|failed|cancelling|cancelled), elapsed time, the CLI\'s final JSON result (artifact path, size, sha256, duration...) once done, and the last log lines.',
    inputSchema: {
      type: "object",
      properties: {
        job_id: { type: "string" },
        tail: { type: "integer", minimum: 0, maximum: 200, description: "Log lines to include (default 15)." },
      },
      required: ["job_id"],
      additionalProperties: false,
    },
    annotations: { title: "Build status", ...RO },
    run: async (a) => text(jobSummary(getJob(a), Math.min(Math.max(Number(a?.tail ?? 15) || 0, 0), 200))),
  },
  {
    name: "ebl_build_logs",
    description: "Return the last N lines of a build job's log (default 200, max 2000). Use after a failure.",
    inputSchema: {
      type: "object",
      properties: { job_id: { type: "string" }, tail: { type: "integer", minimum: 1, maximum: 2000 } },
      required: ["job_id"],
      additionalProperties: false,
    },
    annotations: { title: "Build logs", ...RO },
    run: async (a) => text(clip(tail(getJob(a), Math.min(Math.max(Number(a?.tail ?? 200) || 200, 1), 2000))) || "(no output yet)"),
  },
  {
    name: "ebl_build_cancel",
    description: "Cancel a running build job (sends the CLI the same interrupt as Ctrl-C; it cleans up its container).",
    inputSchema: { type: "object", properties: { job_id: { type: "string" } }, required: ["job_id"], additionalProperties: false },
    annotations: { title: "Cancel build", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    run: async (a) => {
      const job = getJob(a);
      if (job.state !== "running") return text(`Job ${job.id} is already ${job.state}.`);
      job.state = "cancelling";
      job.proc.kill("SIGINT");
      return text(`Cancel requested for job ${job.id}; poll ebl_build_status to confirm.`);
    },
  },
  {
    name: "ebl_build_list",
    description: "List build jobs started in this MCP session.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "List builds", ...RO },
    run: async () => text([...jobs.values()].map((j) => jobSummary(j, 0))),
  },
  {
    name: "ebl_update",
    description:
      "Force-refresh the runner image (and the GUI images, only if already downloaded). Removes the image each pull replaced. Can take 20+ minutes if the runner must be rebuilt from scratch.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "ebl update", readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    run: async () => commandResult("ebl update", await runEbl(["update"], { timeoutMs: 60 * 60_000 })),
  },
  {
    name: "ebl_clean",
    description:
      "Free disk space. Default: remove ebl's stopped build containers. all:true also removes the GUI containers/network, the Gradle/npm cache volumes and every ebl image of every version (next build re-pulls ~GBs). remove_dangling:true additionally deletes ALL dangling untagged Docker images machine-wide. GUI data (history/keystores) is never touched. Confirm with the user before all:true.",
    inputSchema: {
      type: "object",
      properties: {
        all: { type: "boolean" },
        remove_dangling: { type: "boolean", description: "Only with all: also remove dangling images (passes --yes)." },
      },
      additionalProperties: false,
    },
    annotations: { title: "ebl clean", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    run: async (a) => {
      const argv = ["clean"];
      if (bool(a, "all")) argv.push("--all");
      if (bool(a, "remove_dangling")) {
        if (!bool(a, "all")) throw new ToolError("remove_dangling requires all:true.");
        argv.push("--yes");
      }
      return commandResult("ebl clean", await runEbl(argv, { timeoutMs: 15 * 60_000 }));
    },
  },
  {
    name: "ebl_stop",
    description: "Stop and remove the optional GUI containers (build history/keystores are preserved).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "ebl stop", readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async () => commandResult("ebl stop", await runEbl(["stop"], { timeoutMs: 2 * 60_000 })),
  },
];
const TOOL_MAP = new Map(TOOLS.map((t) => [t.name, t]));

// ---------------------------------------------------------------- JSON-RPC / MCP

const send = (msg) => process.stdout.write(JSON.stringify(msg) + "\n");
const reply = (id, result) => send({ jsonrpc: "2.0", id, result });
const fail = (id, code, message) => send({ jsonrpc: "2.0", id, error: { code, message } });

async function handle(msg) {
  const { id, method, params } = msg;
  const isRequest = id !== undefined && id !== null;
  try {
    switch (method) {
      case "initialize": {
        const asked = params?.protocolVersion;
        reply(id, {
          protocolVersion: SUPPORTED_PROTOCOLS.includes(asked) ? asked : SUPPORTED_PROTOCOLS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "ebl", title: "expo-builder-local", version: SERVER_VERSION },
          instructions: INSTRUCTIONS,
        });
        return;
      }
      case "ping":
        if (isRequest) reply(id, {});
        return;
      case "tools/list":
        reply(id, {
          tools: TOOLS.map(({ name, description, inputSchema, annotations }) => ({ name, description, inputSchema, annotations })),
        });
        return;
      case "tools/call": {
        const tool = TOOL_MAP.get(params?.name);
        if (!tool) return fail(id, -32602, `Unknown tool: ${params?.name}`);
        try {
          reply(id, await tool.run(params?.arguments ?? {}));
        } catch (err) {
          // Tool-level failures are results (isError), not protocol errors, so the model sees them.
          reply(id, text(err instanceof ToolError ? err.message : `Unexpected error: ${err?.message ?? err}`, true));
        }
        return;
      }
      default:
        if (isRequest) fail(id, -32601, `Method not found: ${method}`);
    }
  } catch (err) {
    if (isRequest) fail(id, -32603, String(err?.message ?? err));
  }
}

let inFlight = 0;
let inputClosed = false;
const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  if (!line.trim()) return;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return fail(null, -32700, "Parse error");
  }
  if (Array.isArray(msg)) return fail(null, -32600, "Batching is not supported");
  inFlight++;
  void handle(msg).finally(() => {
    inFlight--;
    if (inputClosed && inFlight === 0) shutdown();
  });
});

function shutdown() {
  for (const j of jobs.values()) if (j.state === "running" && j.proc) j.proc.kill("SIGINT");
  setTimeout(() => process.exit(0), 300).unref();
}
rl.on("close", () => {
  inputClosed = true;
  if (inFlight === 0) shutdown();
});
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
