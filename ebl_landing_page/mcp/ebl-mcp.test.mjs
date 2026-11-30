import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const SERVER = join(here, "..", "public", "ebl-mcp.mjs");

function start(env = {}) {
  const child = spawn(process.execPath, [SERVER], {
    env: { ...process.env, EBL_BIN: join(here, "fake-ebl.sh"), ...env },
    stdio: ["pipe", "pipe", "inherit"],
  });
  const pending = new Map();
  let next = 1;
  createInterface({ input: child.stdout }).on("line", (l) => {
    const m = JSON.parse(l);
    pending.get(m.id)?.(m);
    pending.delete(m.id);
  });
  const rpc = (method, params) =>
    new Promise((res) => {
      const id = next++;
      pending.set(id, res);
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  const call = async (name, args = {}) => {
    const r = await rpc("tools/call", { name, arguments: args });
    const t = r.result.content[0].text;
    return { isError: r.result.isError, text: t, json: () => JSON.parse(t) };
  };
  return { child, rpc, call, stop: () => child.kill() };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitDone(s, id) {
  for (let i = 0; i < 50; i++) {
    const st = (await s.call("ebl_build_status", { job_id: id })).json();
    if (st.state !== "running" && st.state !== "cancelling") return st;
    await sleep(100);
  }
  throw new Error("job never finished");
}

test("initialize negotiates protocol and lists tools with schemas", async () => {
  const s = start();
  const init = await s.rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "0" } });
  assert.equal(init.result.protocolVersion, "2025-03-26");
  assert.equal(init.result.serverInfo.name, "ebl");
  const unknown = await s.rpc("initialize", { protocolVersion: "1999-01-01" });
  assert.equal(unknown.result.protocolVersion, "2025-06-18");
  const { result } = await s.rpc("tools/list");
  const names = result.tools.map((t) => t.name);
  for (const n of ["ebl_version", "ebl_build_start", "ebl_build_status", "ebl_clean", "ebl_setup"]) assert.ok(names.includes(n), n);
  assert.ok(result.tools.every((t) => t.inputSchema.type === "object" && t.description));
  assert.equal((await s.rpc("nope")).error.code, -32601);
  s.stop();
});

test("sync tool runs the CLI", async () => {
  const s = start();
  const r = await s.call("ebl_version");
  assert.equal(r.isError, false);
  assert.match(r.text, /ebl 9\.9\.9/);
  s.stop();
});

test("build job: start -> status -> result, secrets redacted, args passed safely", async () => {
  const s = start();
  const started = (await s.call("ebl_build_start", { path: "/tmp/proj", prod: true, expo_token: "tok-SECRET-123" })).json();
  assert.equal(started.state, "running");
  const dup = await s.call("ebl_build_start", { path: "/tmp/proj" });
  assert.equal(dup.isError, true);
  assert.match(dup.text, /already running/);
  const done = await waitDone(s, started.job_id);
  assert.equal(done.state, "succeeded");
  assert.match(done.result.artifact, /app\.apk$/);
  assert.match(done.result.args, /build \/tmp\/proj --json --prod/);
  const logs = (await s.call("ebl_build_logs", { job_id: started.job_id })).text;
  assert.ok(!logs.includes("tok-SECRET-123"), "token leaked into logs");
  assert.match(logs, /token=\*\*\*/);
  s.stop();
});

test("failed build is reported as failed", async () => {
  const s = start();
  const j = (await s.call("ebl_build_start", { path: "/tmp/p2", expo_token: "bad" })).json();
  const done = await waitDone(s, j.job_id);
  assert.equal(done.state, "failed");
  assert.equal(done.result.error, "boom");
  s.stop();
});

test("input validation: flag injection, enums, release requirements", async () => {
  const s = start();
  assert.match((await s.call("ebl_build_start", { path: "--evil" })).text, /must not start with/);
  assert.match((await s.call("ebl_build_start", { path: "/x", artifact: "exe" })).text, /must be one of/);
  assert.match((await s.call("ebl_build_start", { path: "/x", release: true })).text, /requires both/);
  assert.match((await s.call("ebl_build_start", { path: "/x", release: true, keystore: "/home/u/.ssh/id_ed25519", key_alias: "a" })).text, /must be a \.jks/);
  assert.match((await s.call("ebl_clean", { remove_dangling: true })).text, /requires all/);
  assert.equal((await s.call("ebl_build_status", { job_id: "zzz" })).isError, true);
  const c = await s.call("ebl_clean", { all: true, remove_dangling: true });
  assert.match(c.text, /clean --all --yes/);
  s.stop();
});

test("cancel stops a running job", async () => {
  const s = start();
  const j = (await s.call("ebl_build_start", { path: "/tmp/p3", expo_token: "slow" })).json();
  await sleep(300);
  assert.match((await s.call("ebl_build_cancel", { job_id: j.job_id })).text, /Cancel requested/);
  const st = await waitDone(s, j.job_id);
  assert.equal(st.state, "cancelled");
  assert.match((await s.call("ebl_build_cancel", { job_id: j.job_id })).text, /already cancelled/);
  s.stop();
});

test("missing ebl binary gives an actionable error", async () => {
  const s = start({ EBL_BIN: "/nonexistent/ebl" });
  const r = await s.call("ebl_version");
  assert.equal(r.isError, true);
  assert.match(r.text, /Could not run/);
  s.stop();
});
