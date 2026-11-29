import { test } from "node:test";
import assert from "node:assert/strict";
import { handleRpc, quote, TOOLS } from "../lib/mcp-remote.ts";

const call = (name, args = {}) => handleRpc({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }).result;
const body = (r) => r.content[0].text;

test("initialize negotiates and advertises tools only", () => {
  const r = handleRpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } }).result;
  assert.equal(r.protocolVersion, "2025-03-26");
  assert.deepEqual(Object.keys(r.capabilities), ["tools"]);
  assert.equal(handleRpc({ jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "1999" } }).result.protocolVersion, "2025-06-18");
});

test("notifications get no reply, unknown methods error, junk is invalid", () => {
  assert.equal(handleRpc({ jsonrpc: "2.0", method: "notifications/initialized" }), null);
  assert.equal(handleRpc({ jsonrpc: "2.0", id: 3, method: "nope" }).error.code, -32601);
  assert.equal(handleRpc("x").error.code, -32600);
});

test("tools/list exposes read only tools with schemas", () => {
  const { tools } = handleRpc({ jsonrpc: "2.0", id: 1, method: "tools/list" }).result;
  assert.ok(tools.length >= 6);
  for (const t of tools) {
    assert.equal(t.inputSchema.type, "object");
    assert.equal(t.annotations.readOnlyHint, true);
  }
  assert.equal(TOOLS.length, tools.length);
});

test("ebl_build_command composes a safe command and never asks for secrets", () => {
  const r = JSON.parse(body(call("ebl_build_command", { path: "/home/u/my app", prod: true, engine: "gradle" })));
  assert.equal(r.command, "ebl build '/home/u/my app' --json --prod --engine gradle");
  assert.deepEqual(r.environment_variables_user_must_set, {});
  assert.match(r.run_in_background, /&$/);
  const rel = JSON.parse(body(call("ebl_build_command", { path: ".", release: true, keystore: "./k.jks", key_alias: "up" })));
  assert.ok("EXPO_BUILDER_STORE_PASSWORD" in rel.environment_variables_user_must_set);
  assert.ok("EXPO_TOKEN" in rel.environment_variables_user_must_set);
  assert.ok(!JSON.stringify(call("ebl_build_command", {})).includes("--store-password"));
});

test("ebl_build_command rejects injection and bad input", () => {
  assert.match(body(call("ebl_build_command", { path: "--evil" })), /must not start with/);
  assert.match(body(call("ebl_build_command", { path: "a\nb" })), /invalid character/);
  assert.match(body(call("ebl_build_command", { engine: "rm" })), /must be one of/);
  assert.match(body(call("ebl_build_command", { release: true })), /requires both/);
  assert.equal(call("ebl_build_command", { path: "--x" }).isError, true);
});

test("quoting is shell safe for both shells", () => {
  assert.equal(quote("it's $HOME; rm", "posix"), "'it'\\''s $HOME; rm'");
  assert.equal(quote('a "b"', "windows"), '"a ""b"""');
  assert.equal(quote("/plain/path-1.2", "posix"), "/plain/path-1.2");
  assert.equal(quote("~/my app", "posix"), "~/'my app'");
  assert.equal(quote("~/proj", "posix"), "~/proj");
});

test("reference, install, troubleshoot, clean plan, playbook", () => {
  assert.match(body(call("ebl_command_reference", { command: "build" })), /--engine/);
  assert.match(body(call("ebl_command_reference")), /ebl clean/);
  assert.match(body(call("ebl_install", { os: "windows" })), /install\.ps1/);
  assert.match(body(call("ebl_troubleshoot", { symptom: "docker permission denied on socket" })), /newgrp docker/);
  assert.match(body(call("ebl_troubleshoot", { symptom: "zzzz qqqq" })), /No known match/);
  assert.match(body(call("ebl_clean_plan", { goal: "free-space" })), /ebl clean --all/);
  assert.match(body(call("ebl_playbook")), /BACKGROUND/);
  assert.equal(handleRpc({ jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "nope" } }).error.code, -32602);
});
