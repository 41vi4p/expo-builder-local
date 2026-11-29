"use client";

import { useEffect, useState } from "react";
import CodeBlock from "@/components/CodeBlock";
import { AGENTS, installSnippet, type AgentId, type Os } from "@/lib/mcp";

const PLACEHOLDER_ORIGIN = "https://YOUR-EBL-SITE";

export default function McpInstall() {
  const [agentId, setAgentId] = useState<AgentId>("claude-code");
  const [os, setOs] = useState<Os>("posix");
  const [origin, setOrigin] = useState(PLACEHOLDER_ORIGIN);

  // Best-effort defaults from the browser; every choice stays one click away.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- browser-only values, unavailable during SSR/prerender */
    setOrigin(window.location.origin);
    if (navigator.userAgent.toLowerCase().includes("windows")) setOs("windows");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const agent = AGENTS.find((a) => a.id === agentId) ?? AGENTS[0];
  const install = installSnippet(os, origin);

  const pill = (active: boolean) =>
    `rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
      active ? "bg-surface text-text shadow-sm" : "text-text-dim hover:text-text"
    }`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div
          className="inline-flex flex-wrap gap-1 rounded-lg border border-border bg-surface-2 p-1"
          role="tablist"
          aria-label="Coding agent"
        >
          {AGENTS.map((a) => (
            <button
              key={a.id}
              type="button"
              role="tab"
              aria-selected={a.id === agentId}
              onClick={() => setAgentId(a.id)}
              className={pill(a.id === agentId)}
            >
              {a.name}
            </button>
          ))}
        </div>
        <div className="inline-flex rounded-lg border border-border bg-surface-2 p-1" role="tablist" aria-label="Operating system">
          <button type="button" role="tab" aria-selected={os === "posix"} onClick={() => setOs("posix")} className={pill(os === "posix")}>
            Linux / macOS
          </button>
          <button type="button" role="tab" aria-selected={os === "windows"} onClick={() => setOs("windows")} className={pill(os === "windows")}>
            Windows
          </button>
        </div>
      </div>

      <ol className="space-y-5">
        <li>
          <p className="mb-2 text-sm text-text">
            <span className="mr-2 font-mono text-accent">1</span>Download the server. It is one dependency-free file and needs Node.js 18+ and the{" "}
            <code className="font-mono text-accent">ebl</code> CLI installed.
          </p>
          <CodeBlock label={install.label} code={install.code} />
        </li>
        <li>
          <p className="mb-2 text-sm text-text">
            <span className="mr-2 font-mono text-accent">2</span>Add it to {agent.name}
            {agent.note ? <span className="text-text-dim"> ({agent.note})</span> : null}
          </p>
          <div className="space-y-3">
            {agent.snippets(os).map((s) => (
              <CodeBlock key={s.label} label={s.label} code={s.code} />
            ))}
          </div>
        </li>
        <li>
          <p className="text-sm text-text">
            <span className="mr-2 font-mono text-accent">3</span>Restart the agent and ask: <em>&ldquo;build this Expo project with ebl&rdquo;</em>.
          </p>
        </li>
      </ol>
    </div>
  );
}
