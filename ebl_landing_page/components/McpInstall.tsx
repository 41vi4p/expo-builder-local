"use client";

import { useEffect, useState } from "react";
import CodeBlock from "@/components/CodeBlock";
import { AGENTS, type AgentId } from "@/lib/mcp";

const PLACEHOLDER_ORIGIN = "https://YOUR-EBL-SITE";

export default function McpInstall() {
  const [agentId, setAgentId] = useState<AgentId>("claude-code");
  const [origin, setOrigin] = useState(PLACEHOLDER_ORIGIN);

  // The URL to add is this site's own origin, known only in the browser.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only value, unavailable during SSR/prerender
    setOrigin(window.location.origin);
  }, []);

  const agent = AGENTS.find((a) => a.id === agentId) ?? AGENTS[0];

  return (
    <div className="space-y-5">
      <div className="inline-flex flex-wrap gap-1 rounded-lg border border-border bg-surface-2 p-1" role="tablist" aria-label="Coding agent">
        {AGENTS.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={a.id === agentId}
            onClick={() => setAgentId(a.id)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              a.id === agentId ? "bg-surface text-text shadow-sm" : "text-text-dim hover:text-text"
            }`}
          >
            {a.name}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        <p className="text-sm text-text">
          Add this to {agent.name}
          {agent.note ? <span className="text-text-dim"> ({agent.note})</span> : null}:
        </p>
        {agent.hosted(`${origin}/mcp`).map((s) => (
          <CodeBlock key={s.label} label={s.label} code={s.code} />
        ))}
      </div>

      <p className="text-sm text-text-dim">
        Then restart the agent and ask it to <em>build this Expo project with ebl</em>. It runs the commands on your machine, so the{" "}
        <code className="font-mono text-accent">ebl</code> CLI needs to be installed.
      </p>
    </div>
  );
}
