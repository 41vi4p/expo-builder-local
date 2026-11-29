import { handleRpc, type RpcResponse } from "@/lib/mcp-remote.ts";

// Hosted MCP endpoint (Streamable HTTP, stateless, JSON responses only).
// Add to a coding agent by URL: https://<this-site>/mcp
export const dynamic = "force-dynamic";

const MAX_BODY = 64 * 1024;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id",
  "Access-Control-Max-Age": "86400",
};

function json(body: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...CORS, ...extra },
  });
}

export async function POST(request: Request) {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Request too large" } }, 413);

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }
  if (raw.length > MAX_BODY) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Request too large" } }, 413);

  let msg: unknown;
  try {
    msg = JSON.parse(raw);
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }

  // JSON-RPC batches (allowed by the 2025-03-26 revision): answer each request.
  if (Array.isArray(msg)) {
    if (msg.length === 0 || msg.length > 20) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid batch" } }, 400);
    const replies = msg.map(handleRpc).filter((r): r is RpcResponse => r !== null);
    return replies.length ? json(replies) : new Response(null, { status: 202, headers: CORS });
  }

  const reply = handleRpc(msg);
  return reply ? json(reply) : new Response(null, { status: 202, headers: CORS });
}

// No server initiated SSE stream: tell clients so (the spec allows 405).
export function GET() {
  return new Response("This MCP endpoint accepts POST (Streamable HTTP, JSON responses).", {
    status: 405,
    headers: { Allow: "POST, OPTIONS", ...CORS },
  });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
