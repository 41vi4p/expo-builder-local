import type { Metadata } from "next";
import CodeBlock from "@/components/CodeBlock";
import McpInstall from "@/components/McpInstall";
import { HOSTED_TOOLS, MCP_TOOLS } from "@/lib/mcp";
import { siteOrigin } from "@/lib/site";

export const metadata: Metadata = {
  title: "Docs | expo-builder-local",
  description:
    "Installation, full CLI reference, build engines, signing, the optional web GUI, the MCP server for coding agents, security, troubleshooting and license for expo-builder-local (ebl).",
};

const REPO_URL = "https://github.com/41vi4p/expo-builder-local";

type NavGroup = { title: string; items: { href: string; label: string }[] };

const NAV: NavGroup[] = [
  {
    title: "Getting started",
    items: [
      { href: "#overview", label: "Overview" },
      { href: "#requirements", label: "Requirements" },
      { href: "#installation", label: "Installation" },
      { href: "#quick-start", label: "Quick start" },
    ],
  },
  {
    title: "CLI reference",
    items: [
      { href: "#cli-overview", label: "Global options" },
      { href: "#cmd-create", label: "ebl create" },
      { href: "#cmd-setup", label: "ebl setup" },
      { href: "#cmd-config", label: "ebl config" },
      { href: "#cmd-build", label: "ebl build" },
      { href: "#cmd-start", label: "ebl start / stop" },
      { href: "#cmd-update", label: "ebl update" },
      { href: "#cmd-clean", label: "ebl clean" },
      { href: "#cmd-completion", label: "ebl completion" },
    ],
  },
  {
    title: "Guides",
    items: [
      { href: "#build-engines", label: "Build engines" },
      { href: "#build-output", label: "Build output" },
      { href: "#accounts", label: "Multiple Expo accounts" },
      { href: "#signing", label: "Signing" },
      { href: "#gui", label: "Web GUI (optional)" },
      { href: "#mcp", label: "MCP server" },
      { href: "#disk-space", label: "Freeing disk space" },
    ],
  },
  {
    title: "Reference",
    items: [
      { href: "#files", label: "Files and Docker objects" },
      { href: "#env", label: "Environment variables" },
      { href: "#exit-codes", label: "Exit codes" },
      { href: "#security", label: "Security" },
      { href: "#troubleshooting", label: "Troubleshooting" },
      { href: "#uninstall", label: "Uninstall" },
      { href: "#license", label: "License" },
    ],
  },
];

type Row = [string, React.ReactNode];

const ENGINES = [
  {
    name: "eas (default for ebl build)",
    how: "Runs eas build --local inside the container: the same command EAS's own cloud workers run, on your machine. Uses your project's eas.json profile as is.",
    account: "Yes. Needs an Expo access token.",
  },
  {
    name: "gradle",
    how: "expo prebuild generates the native android/ project, then Gradle compiles it directly in the container.",
    account: "No. Fully offline once dependencies are cached.",
  },
  {
    name: "auto",
    how: "Uses EAS if the project has an eas.json and a token is available, otherwise falls back to Gradle.",
    account: "Optional.",
  },
];

const TROUBLESHOOTING: { q: string; a: React.ReactNode }[] = [
  {
    q: "ebl setup says Docker isn't reachable right after installing it",
    a: (
      <>
        Log out and back in (or run <code>newgrp docker</code>) so your session picks up docker group membership, then re-run{" "}
        <code>ebl setup</code>.
      </>
    ),
  },
  {
    q: "ebl build asks for an Expo token but I only want an offline build",
    a: (
      <>
        <code>ebl build</code> defaults to the EAS engine. Pass <code>--engine gradle</code> (no account needed), or{" "}
        <code>--engine auto</code> to fall back to Gradle when no token is available.
      </>
    ),
  },
  {
    q: "ebl start without --gui just prints a message",
    a: (
      <>
        That is intentional. The GUI is optional and its images are never downloaded implicitly. Run{" "}
        <code>ebl start --gui</code>; it tells you the extra download size and asks before pulling anything.
      </>
    ),
  },
  {
    q: "The build hangs at Install",
    a: "The first build of a project downloads its full node_modules. Later builds reuse the shared npm and Gradle cache volumes and are much faster.",
  },
  {
    q: "eas build --local failed, or credential errors",
    a: (
      <>
        The EAS engine needs a real Expo access token (<code>ebl config</code>, <code>EXPO_TOKEN</code>, a{" "}
        <code>.ebl-token</code> file, or <code>--expo-token</code>) and a valid <code>eas.json</code> profile.
      </>
    ),
  },
  {
    q: "The Play Store rejects my AAB",
    a: (
      <>
        Build with <code>--release</code> and a real upload keystore. The default debug signing is never accepted.
      </>
    ),
  },
  {
    q: "The build fails or Docker crashes under load (especially on Windows)",
    a: "A cold build compiles native code for four CPU architectures. Aim for 16 GB RAM or more. On Windows, Docker Desktop's WSL2 VM running out of memory crashes its Engine API outright, so give it more memory in the WSL2 settings.",
  },
  {
    q: "Path is outside the configured allowed roots (GUI)",
    a: (
      <>
        The projects folder saved by <code>ebl config</code> does not cover the folder you picked in the GUI. Re-run{" "}
        <code>ebl config</code> and choose a parent folder that contains it.
      </>
    ),
  },
  {
    q: "apt install ebl fails with a signature or NO_PUBKEY error",
    a: "The keyring at /usr/share/keyrings/ebl-archive-keyring.gpg is missing or stale. Re-run the three commands from the APT installation steps, or re-run install.sh.",
  },
  {
    q: "install.sh falls back to a tarball on an Arch-based distro",
    a: (
      <>
        Either it was run as root (<code>makepkg</code> refuses that, so re-run as a regular user), or the{" "}
        <code>base-devel</code> group is missing (<code>sudo pacman -S --needed base-devel</code>).
      </>
    ),
  },
];

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-b border-border py-12 first:pt-0">
      <h2 className="font-display text-2xl font-semibold tracking-tight">{title}</h2>
      <div className="mt-5 space-y-4 text-sm text-text-dim sm:text-base [&_code]:font-mono [&_code]:text-accent [&_strong]:text-text">
        {children}
      </div>
    </section>
  );
}

function Sub({ children }: { children: React.ReactNode }) {
  return <h3 className="pt-3 font-display text-lg font-semibold text-text">{children}</h3>;
}

function Table({ head, rows }: { head?: [string, string]; rows: Row[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-left text-sm">
        {head && (
          <thead>
            <tr className="border-b border-border bg-surface-2 font-mono text-xs text-text-dim">
              <th className="px-4 py-2 font-medium">{head[0]}</th>
              <th className="px-4 py-2 font-medium">{head[1]}</th>
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k} className="border-b border-border last:border-0">
              <td className="whitespace-nowrap px-4 py-3 align-top font-mono text-accent">{k}</td>
              <td className="px-4 py-3 text-text-dim [&_code]:font-mono [&_code]:text-accent">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function DocsPage() {
  return (
    <div className="mx-auto max-w-6xl px-6 py-12 sm:py-16">
      <span className="phase-tag">docs</span>
      <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Documentation</h1>
      <p className="mt-2 max-w-2xl text-text-dim">
        Everything from installing <code className="font-mono text-accent">ebl</code> to scripting it, driving it from a
        coding agent, and cleaning up after it. Run <code className="font-mono text-accent">ebl &lt;command&gt; --help</code>{" "}
        for the same reference in your terminal. Source and issues live on{" "}
        <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
          GitHub
        </a>
        .
      </p>

      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-[210px_1fr]">
        <nav className="hidden lg:block" aria-label="Documentation sections">
          <div className="sticky top-24 max-h-[calc(100vh-7rem)] space-y-5 overflow-y-auto pr-2">
            {NAV.map((g) => (
              <div key={g.title}>
                <p className="px-2 font-mono text-[11px] uppercase tracking-wider text-text-dim">{g.title}</p>
                <ul className="mt-1.5 space-y-0.5 font-mono text-sm">
                  {g.items.map((n) => (
                    <li key={n.href}>
                      <a href={n.href} className="block rounded-md px-2 py-1 text-text-dim transition-colors hover:bg-surface-2 hover:text-text">
                        {n.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>

        <div className="min-w-0">
          {/* ------------------------------------------------------------ overview */}
          <Section id="overview" title="Overview">
            <p>
              <strong>expo-builder-local</strong> turns a managed Expo project (SDK 56 or newer) into a signed Android
              APK or AAB entirely on your own machine. Each build runs in one disposable Docker container that carries
              the whole Android toolchain, so you never install an Android SDK, JDK or Gradle yourself, and nothing about
              your host changes.
            </p>
            <p>The project ships as four parts that are versioned together:</p>
            <Table
              rows={[
                ["ebl (CLI)", "A single static Go binary. Talks to the Docker Engine API directly. Does everything: create, build, clean, update. This is the main interface."],
                ["Runner image", "Ubuntu 24.04 with the current Node LTS, JDK 17, the Android SDK and NDK, and eas-cli. Pulled once, then reused. A fresh container is started and thrown away for every build."],
                ["Orchestrator + web GUI", "Optional. A Fastify backend and a Next.js dashboard for live charts, build history and a keystore manager. Not downloaded unless you ask for it."],
                ["MCP server", "Optional. A hosted URL you add to Claude Code, OpenCode, Codex, Cursor and other coding agents so they know exactly how to drive the CLI. See the MCP server section."],
              ]}
            />
            <p>
              The CLI works completely on its own. <code>ebl create</code> and <code>ebl build</code> do not need{" "}
              <code>setup</code>, <code>config</code> or the GUI.
            </p>
          </Section>

          {/* -------------------------------------------------------- requirements */}
          <Section id="requirements" title="Requirements">
            <Table
              head={["Item", "Details"]}
              rows={[
                ["OS", "Linux (x86_64), or Windows 10/11 with Docker Desktop. macOS can run the CLI but is not a tested target for the runner image."],
                ["Docker", "Docker Engine on Linux, Docker Desktop on Windows. Must be installed and running. On Linux, ebl setup can install it for you."],
                ["RAM", "16 GB or more recommended. A cold build compiles native code for four CPU architectures plus the Kotlin and JS toolchains."],
                ["CPU", "4 cores or more recommended. Gradle and Kotlin annotation processing parallelize well."],
                ["Disk", "About 40 GB free. Covers the runner image (about 6.8 GB), Gradle and npm caches that grow over a few builds, and WSL2 swap headroom on Windows."],
                ["Node.js", "Only needed on the host for ebl create (it uses npx) and for the optional local MCP server (18 or newer). ebl build needs no host Node."],
                ["Project", "A managed Expo project, SDK 56 or newer, with a package.json that depends on expo."],
              ]}
            />
          </Section>

          {/* ---------------------------------------------------------- installation */}
          <Section id="installation" title="Installation">
            <p>
              The <a href="/download" className="text-accent hover:underline">Download page</a> has every option with
              copy buttons. In short:
            </p>
            <Sub>Debian and Ubuntu (APT, recommended)</Sub>
            <p>The hosted repository is GPG signed, and sudo apt upgrade picks up new releases automatically.</p>
            <CodeBlock
              label="bash"
              code={`curl -fsSL https://41vi4p.github.io/expo-builder-local/apt/pubkey.gpg | sudo gpg --dearmor -o /usr/share/keyrings/ebl-archive-keyring.gpg
echo "deb [arch=amd64 signed-by=/usr/share/keyrings/ebl-archive-keyring.gpg] https://41vi4p.github.io/expo-builder-local/apt stable main" | sudo tee /etc/apt/sources.list.d/ebl.list
sudo apt update && sudo apt install ebl`}
            />
            <Sub>Any Linux distro (one-line installer)</Sub>
            <p>
              Detects your system: uses the APT repo on Debian and Ubuntu, builds a native pacman package from source on
              Arch-based distros, and otherwise falls back to a prebuilt tarball.
            </p>
            <CodeBlock label="bash" code="curl -fsSL https://raw.githubusercontent.com/41vi4p/expo-builder-local/main/install.sh | sh" />
            <Sub>Windows</Sub>
            <p>Needs Docker Desktop. The installer puts ebl.exe on your PATH. You can also download the ebl-setup installer from the GitHub releases page.</p>
            <CodeBlock label="powershell" code="irm https://raw.githubusercontent.com/41vi4p/expo-builder-local/main/windows/install.ps1 | iex" />
            <Sub>Verify</Sub>
            <CodeBlock
              label="bash"
              code={`ebl --version    # version, Go version, platform, and a once a day check for a newer release
ebl --about      # developer, license and repository`}
            />
          </Section>

          {/* ------------------------------------------------------------ quick start */}
          <Section id="quick-start" title="Quick start">
            <CodeBlock
              label="bash"
              code={`ebl create . myapp            # optional: scaffold a brand new Expo app in ./myapp
ebl setup                      # once: checks Docker, pulls the runner image
cd myapp
ebl build . --engine gradle    # signed (debug) APK, no Expo account needed
ebl build . --prod             # AAB, production profile (EAS engine, needs an Expo token)`}
            />
            <p>
              The first build downloads dependencies and is slow. Later builds reuse the shared caches. When it finishes,
              the artifact is in <code>ebl_builds/v&lt;version&gt;-build&lt;n&gt;/</code> inside your project and the CLI
              prints its size, SHA-256 and duration.
            </p>
            <p>
              <code>ebl setup</code> is optional. If the runner image is missing, <code>ebl build</code> pulls it (or
              builds it locally if it is not published yet) the first time it needs it.
            </p>
          </Section>

          {/* ------------------------------------------------------------ CLI overview */}
          <Section id="cli-overview" title="CLI: global options">
            <CodeBlock label="usage" code="ebl <command> [options]" />
            <Table
              head={["Command", "Purpose"]}
              rows={[
                ["create", "Scaffold a brand new Expo app on this machine."],
                ["setup", "One time: check or install Docker, pull the runner image."],
                ["config", "Interactive wizard: projects folder, Expo tokens, GUI ports."],
                ["build", "Build a project into an APK or AAB. Works standalone."],
                ["start / stop", "Run or stop the optional web GUI (start needs --gui)."],
                ["update", "Force refresh the runner image (and GUI images if you have them)."],
                ["clean", "Remove stopped build containers; with --all, free everything ebl left behind."],
                ["completion", "Print a shell completion script."],
              ]}
            />
            <Table
              head={["Option", "Meaning"]}
              rows={[
                ["-h, --help", "Show help. Works on the top level and on every command."],
                ["-v, --version", "Show the ebl version, Go version, platform and host OS. Checks GitHub once per 24 hours and tells you if a newer release exists."],
                ["--about", "Show developer, license and repository."],
              ]}
            />
          </Section>

          {/* ---------------------------------------------------------------- create */}
          <Section id="cmd-create" title="ebl create">
            <CodeBlock label="usage" code="ebl create <path> <name> [--template <name>]" />
            <p>
              Scaffolds a brand new Expo app named <code>&lt;name&gt;</code> inside the directory <code>&lt;path&gt;</code>{" "}
              using <code>npx create-expo-app</code>. It runs directly on your machine, never in Docker, because
              scaffolding needs nothing a build container provides. Requires Node.js on your PATH; if it is missing you get
              a message pointing at nodejs.org.
            </p>
            <Table
              head={["Argument / option", "Meaning"]}
              rows={[
                ["path", "Directory the new app's folder is created inside."],
                ["name", "Name of the app and of its folder."],
                ["--template <name>", "Passed straight through to create-expo-app (a template name or an npm package)."],
              ]}
            />
            <CodeBlock
              label="bash"
              code={`ebl create . myapp                       # creates ./myapp
ebl create ~/work shop --template blank-ts`}
            />
          </Section>

          {/* ----------------------------------------------------------------- setup */}
          <Section id="cmd-setup" title="ebl setup">
            <CodeBlock label="usage" code="ebl setup" />
            <p>
              One time setup. It checks that Docker is reachable and pulls the runner image. On Linux, if Docker is not
              installed it offers to install it through the official convenience script (asks for sudo, then also enables
              and starts the service and adds you to the docker group). On Windows it points you at Docker Desktop and
              does not install anything itself.
            </p>
            <p>
              Setup downloads <strong>only the runner image</strong>. The optional GUI images are never pulled here, which
              keeps the CLI lightweight. It takes no options other than <code>-h</code>.
            </p>
          </Section>

          {/* ----------------------------------------------------------------- config */}
          <Section id="cmd-config" title="ebl config">
            <CodeBlock label="usage" code="ebl config" />
            <p>
              An interactive wizard. Press Enter to keep the value shown in brackets. It saves:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Your <strong>projects folder</strong>, the parent directory the GUI lets you browse.</li>
              <li>A <strong>default Expo token</strong> and optional per account tokens (see Multiple Expo accounts).</li>
              <li>The <strong>orchestrator port</strong> (default 4001) and <strong>web GUI port</strong> (default 3000).</li>
            </ul>
            <p>
              You only need it for the GUI or to save Expo tokens. Secrets in the saved file are AES-256-GCM encrypted
              with a machine local key (see Files and Docker objects).
            </p>
          </Section>

          {/* ------------------------------------------------------------------ build */}
          <Section id="cmd-build" title="ebl build">
            <CodeBlock label="usage" code="ebl build [path] [options]" />
            <p>
              Builds the Expo project at <code>path</code> (default: the current directory) into a signed APK or AAB inside
              a disposable container. Run it from anywhere, against any Expo project root.
            </p>
            <Sub>What to build</Sub>
            <Table
              head={["Option", "Meaning"]}
              rows={[
                ["--prod", "Shortcut for --artifact aab --profile production."],
                ["-a, --artifact <type>", "apk or aab. Default apk (aab with --prod)."],
                ["-p, --profile <name>", "eas.json build profile. Default preview (production with --prod, or the project's first declared profile)."],
                ["-e, --engine <engine>", "auto, gradle or eas. Default eas. See Build engines."],
              ]}
            />
            <Sub>Signing</Sub>
            <Table
              head={["Option", "Meaning"]}
              rows={[
                ["--release", "Sign with a real keystore instead of the debug keystore. Requires --keystore and --key-alias."],
                ["--keystore <path>", "Path to a .jks or .keystore file."],
                ["--store-password <pw>", "Keystore password, or set EXPO_BUILDER_STORE_PASSWORD."],
                ["--key-alias <alias>", "Key alias."],
                ["--key-password <pw>", "Key password, or set EXPO_BUILDER_KEY_PASSWORD. Defaults to the store password."],
                ["--expo-token <token>", "Expo access token for the eas engine. See Multiple Expo accounts for the full resolution order."],
              ]}
            />
            <Sub>Output modes</Sub>
            <Table
              head={["Option", "Meaning"]}
              rows={[
                ["(default)", "A live dashboard that redraws in place: current phase, a weighted progress bar, elapsed time and the container's CPU and memory. Falls back to the raw log automatically when stdout is not a terminal (CI, redirected output). On failure, the buffered log lines are printed afterwards so nothing is lost."],
                ["--logs", "Show the full raw build log instead of the dashboard."],
                ["--json", "Print exactly one JSON object on stdout (the result). Everything else, including the log, moves to stderr. Never prompts, so pass the Expo token up front."],
                ["--tui", "Interactive setup with arrow key menus for artifact, profile, engine and signing, then builds. Needs a real terminal on both stdin and stdout and cannot be combined with --json."],
              ]}
            />
            <Sub>Advanced</Sub>
            <Table
              head={["Option", "Meaning"]}
              rows={[
                ["--runner-image <tag>", "Use a different runner image tag. Default 41vi4p/expo-builder-local-runner:latest."],
                ["--gradle-cache-volume <n>", "Docker volume for the Gradle cache. Default expo-builder-local_gradle-cache."],
                ["--npm-cache-volume <n>", "Docker volume for the npm cache. Default expo-builder-local_npm-cache."],
                ["--docker-socket <path>", "Docker socket path. Default /var/run/docker.sock. Ignored on Windows, which uses Docker Desktop's named pipe."],
              ]}
            />
            <Sub>Examples</Sub>
            <CodeBlock
              label="bash"
              code={`ebl build .                                  # apk, preview profile, eas engine
ebl build . --engine gradle                  # fully offline, no Expo account
ebl build . --prod                           # aab + production profile
ebl build . --release --keystore ./release.jks --key-alias upload \\
  --store-password "$STORE_PW" --key-password "$KEY_PW"
ebl build . --json > result.json             # scripting and CI
ebl build . --tui                            # pick options from menus`}
            />
            <p>
              Prefer the environment variables (<code>EXPO_TOKEN</code>, <code>EXPO_BUILDER_STORE_PASSWORD</code>,{" "}
              <code>EXPO_BUILDER_KEY_PASSWORD</code>) over flags for secrets, since flag values can end up in your shell
              history.
            </p>
            <Sub>JSON result</Sub>
            <CodeBlock
              label="ebl build --json"
              code={`{"success":true,"artifactPath":"/abs/path/ebl_builds/v1.2.0-build4/app.apk",
 "sizeBytes":61234567,"versionName":"1.2.0","versionCode":"12","applicationId":"com.acme.shop",
 "engine":"gradle","buildNumber":"4","durationSeconds":412,
 "gitCommit":"a1b2c3d","gitBranch":"main","sha256":"..."}

{"success":false,"error":"...","durationSeconds":37}      // failure
{"success":false,"cancelled":true,"durationSeconds":9}    // Ctrl-C`}
            />
            <p>
              Press Ctrl-C during a build to cancel it. The CLI stops the container and exits with code 130.
            </p>
          </Section>

          {/* ------------------------------------------------------------------ start */}
          <Section id="cmd-start" title="ebl start and ebl stop">
            <CodeBlock
              label="usage"
              code={`ebl start --gui
ebl stop`}
            />
            <p>
              <code>ebl start --gui</code> runs the optional orchestrator and web GUI as two Docker containers (
              <code>ebl-orchestrator</code> and <code>ebl-web</code> on a network called <code>ebl-network</code>) using
              the settings from <code>ebl config</code>. No git checkout or docker compose file is needed.
            </p>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <strong>--gui is required.</strong> Plain <code>ebl start</code> explains this and exits, so nothing is
                downloaded by accident.
              </li>
              <li>
                <strong>It asks before downloading.</strong> If the orchestrator or web image is not on your machine, it
                shows the extra download (about 185 MB compressed, roughly 500 MB on disk) and asks for confirmation. The
                default answer is No, and answering No downloads nothing.
              </li>
              <li>If the images are already cached, it only offers to check for newer versions.</li>
              <li>It waits for both services to report healthy, then prints the GUI URL.</li>
            </ul>
            <p>
              <code>ebl stop</code> stops and removes both containers. Build history and keystores live in a separate
              Docker volume (<code>ebl-orchestrator-data</code>) and are preserved.
            </p>
          </Section>

          {/* ----------------------------------------------------------------- update */}
          <Section id="cmd-update" title="ebl update">
            <CodeBlock label="usage" code="ebl update [--runner-image <tag>] [--orchestrator-image <tag>] [--web-image <tag>] [--docker-socket <path>]" />
            <p>
              Force refreshes the runner image right now. A plain pull only transfers layers that changed upstream, so it
              cannot fix an image whose published tag was itself built from a stale layer cache (for example eas-cli
              resolving &quot;latest&quot; once and then being reused). <code>ebl update</code> always re-pulls, and if
              pulling is impossible (offline, or a custom image that was never published) it rebuilds the runner from the
              bundled context with Docker&apos;s build cache fully disabled. That rebuild can take 10 to 20 minutes.
            </p>
            <ul className="list-disc space-y-2 pl-5">
              <li>The GUI images are refreshed too, but only if you have already downloaded them. It never pulls them for the first time.</li>
              <li>After each pull, the image it replaced is deleted so old versions do not pile up as untagged leftovers.</li>
            </ul>
          </Section>

          {/* ------------------------------------------------------------------ clean */}
          <Section id="cmd-clean" title="ebl clean">
            <CodeBlock label="usage" code="ebl clean [--all] [--include-gui-data] [-y|--yes] [--gradle-cache-volume <n>] [--npm-cache-volume <n>] [--docker-socket <path>]" />
            <p>
              By default it removes ebl&apos;s own stopped build containers, the leftovers of an interrupted or crashed build.
              With <code>--all</code> it frees everything else too. See Freeing disk space for the details.
            </p>
            <Table
              head={["Option", "Meaning"]}
              rows={[
                ["--all", "Also remove the GUI containers and network, the cache volumes, every ebl image of every version, and (after asking) dangling images. Prints the space reclaimed."],
                ["--include-gui-data", "With --all: also delete the GUI data volume (build history, saved keystores and tokens). Irreversible, asks first."],
                ["-y, --yes", "Answer yes to the command's own prompts."],
                ["--gradle-cache-volume, --npm-cache-volume", "Use these volume names if you customized them for ebl build."],
              ]}
            />
            <p>
              <code>--all</code> refuses to run while a build is in progress.
            </p>
          </Section>

          {/* ------------------------------------------------------------- completion */}
          <Section id="cmd-completion" title="ebl completion">
            <CodeBlock label="usage" code="ebl completion <bash|zsh|fish|powershell>" />
            <p>Prints a completion script for subcommands, their flags, and the valid values of --artifact and --engine.</p>
            <CodeBlock
              label="bash"
              code={`echo 'source <(ebl completion bash)' >> ~/.bashrc       # bash
echo 'source <(ebl completion zsh)' >> ~/.zshrc         # zsh
ebl completion fish > ~/.config/fish/completions/ebl.fish   # fish
ebl completion powershell >> $PROFILE                    # PowerShell`}
            />
          </Section>

          {/* ---------------------------------------------------------- build engines */}
          <Section id="build-engines" title="Build engines">
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-2 font-mono text-xs text-text-dim">
                    <th className="px-4 py-2 font-medium">Engine</th>
                    <th className="px-4 py-2 font-medium">How</th>
                    <th className="px-4 py-2 font-medium">Expo account?</th>
                  </tr>
                </thead>
                <tbody>
                  {ENGINES.map((e) => (
                    <tr key={e.name} className="border-b border-border last:border-0">
                      <td className="whitespace-nowrap px-4 py-3 align-top font-medium text-text">{e.name}</td>
                      <td className="px-4 py-3 align-top text-text-dim">{e.how}</td>
                      <td className="px-4 py-3 align-top text-text-dim">{e.account}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              Pick <code>gradle</code> when you want a build with no Expo account and no network dependency beyond the
              first dependency download.
            </p>
          </Section>

          {/* ----------------------------------------------------------- build output */}
          <Section id="build-output" title="Build output">
            <p>Every build goes through the same phases, whether you watch the dashboard, the raw log or the GUI:</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li><strong>Prepare</strong>: your project is copied into a clean container.</li>
              <li><strong>Install</strong>: npm dependencies, cached across builds.</li>
              <li><strong>Prebuild or EAS</strong>: generates the native project, or hands over to eas-cli.</li>
              <li><strong>Signing</strong>: debug or release signing is wired in.</li>
              <li><strong>Compile</strong>: Gradle builds the APK or AAB.</li>
              <li><strong>Collect</strong>: the artifact is copied out and measured.</li>
            </ol>
            <p>
              The artifact lands in <code>&lt;project&gt;/ebl_builds/v&lt;app-version&gt;-build&lt;n&gt;/</code>. The build
              number <code>n</code> comes from a counter in <code>ebl_builds/.build-counter</code>, local to that project, so
              &quot;build 4&quot; always means the same thing however often a version is rebuilt. <code>ebl_builds/</code> is added
              to the project&apos;s <code>.gitignore</code> on the first build. The result reports the size, version name and
              code, application ID, engine, duration, git commit and branch, and the SHA-256 of the artifact.
            </p>
          </Section>

          {/* ----------------------------------------------------------------- accounts */}
          <Section id="accounts" title="Multiple Expo accounts">
            <p>
              If your apps are not all under one EAS account, save one token per account in <code>ebl config</code>{" "}
              instead of juggling <code>--expo-token</code>. <code>ebl build</code> then picks the right one by matching
              the project&apos;s <code>app.json</code> <code>expo.owner</code> field.
            </p>
            <Sub>Resolution order</Sub>
            <ol className="list-decimal space-y-1 pl-5">
              <li><code>--expo-token</code> flag or the <code>EXPO_TOKEN</code> environment variable (explicit override)</li>
              <li>A <code>.ebl-token</code> file in the project root</li>
              <li>The saved token whose owner matches the project&apos;s <code>expo.owner</code></li>
              <li>The default token from <code>ebl config</code></li>
            </ol>
            <p>
              If none resolve and the engine needs a token (<code>eas</code>, or <code>auto</code> with an{" "}
              <code>eas.json</code>), you are prompted with hidden input and offered to save it to{" "}
              <code>.ebl-token</code>. That file is added to the project&apos;s <code>.gitignore</code> automatically. With{" "}
              <code>--json</code> there is no prompt, so supply the token up front.
            </p>
          </Section>

          {/* ------------------------------------------------------------------ signing */}
          <Section id="signing" title="Signing">
            <p>
              <strong>Debug</strong> is the default. Every build is signed with Expo&apos;s default debug keystore. Good for a
              test device, never accepted by the Play Store.
            </p>
            <p>
              <strong>Release</strong> uses your own keystore: pass <code>--release --keystore &lt;file&gt; --key-alias
              &lt;alias&gt;</code> plus the passwords (environment variables preferred). Passwords are only held in memory
              for that one build. Nothing is left in your project afterwards:
            </p>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <strong>Gradle engine</strong>: the keystore is wired into a generated <code>keystore.properties</code> and
                a patched release signing config, both removed the moment the build ends, success or failure.
              </li>
              <li>
                <strong>EAS engine</strong>: written to a temporary local <code>credentials.json</code> and an{" "}
                <code>eas.json</code> override for that profile, also cleaned up automatically.
              </li>
            </ul>
            <p>For Play Store uploads, build an AAB with release signing and a real upload keystore.</p>
          </Section>

          {/* --------------------------------------------------------------------- gui */}
          <Section id="gui" title="Web GUI (optional)">
            <p>
              The GUI is a convenience layer for people who want live charts and history. Start it with{" "}
              <code>ebl start --gui</code> and open the printed URL (default <code>http://localhost:3000</code>).
            </p>
            <ol className="list-decimal space-y-1 pl-5">
              <li><strong>Pick a project</strong> in the directory browser, which starts at the folder you set in ebl config. A green badge confirms an Expo project.</li>
              <li><strong>Configure the build</strong>: artifact, profile (read from eas.json), engine, and debug or release signing.</li>
              <li><strong>Watch it build</strong>: a phase rail with elapsed time, percentage and ETA, streamed logs, and CPU, memory, network and disk charts.</li>
              <li><strong>Get the artifact</strong>: a metrics report with build number, size and delta against your last build, duration, version, application ID, SHA-256, and a download button.</li>
            </ol>
            <p>
              Builds started from the CLI and from the GUI are independent: CLI builds are not recorded in the GUI&apos;s
              history. The GUI also has a keystore manager and a saved Expo tokens panel. Both services bind to{" "}
              <code>127.0.0.1</code> by default.
            </p>
          </Section>

          {/* --------------------------------------------------------------------- mcp */}
          <Section id="mcp" title="MCP server for coding agents">
            <p>
              This site hosts an MCP server at <code>/mcp</code> (Streamable HTTP). Add that one URL to Claude Code,
              OpenCode, Codex CLI, Gemini CLI, Cursor, VS Code, Windsurf, Claude Desktop, or any MCP client, with nothing
              to download. It gives your agent the exact, shell safe <code>ebl</code> commands for what you ask, and the
              agent runs them in its own shell on your machine. Install the <code>ebl</code> CLI first.
            </p>
            <McpInstall />
            <Sub>Tools of the hosted server</Sub>
            <Table rows={HOSTED_TOOLS.map((t): Row => [t.name, t.body])} />
            <p>
              A hosted server cannot reach your Docker, your project folders or your keystores, so it never runs a build
              itself. That is also why it is safe to use: it is read only, stateless, and never receives your Expo token or
              keystore passwords. <code>ebl_build_command</code> only names the environment variables you should set.
            </p>
            <Sub>Optional: a local server that runs builds for the agent</Sub>
            <p>
              If you want the agent to start, watch and cancel builds through MCP tools instead of its shell, there is also a
              single file local server. It needs Node.js 18 or newer and runs on your machine over stdio. Download it once:
            </p>
            <CodeBlock
              label="Linux / macOS"
              code={`curl -fsSL --create-dirs ${siteOrigin()}/ebl-mcp.mjs -o ~/.ebl/ebl-mcp.mjs`}
            />
            <CodeBlock
              label="Windows (PowerShell)"
              code={`New-Item -ItemType Directory -Force "$env:USERPROFILE\\.ebl" | Out-Null
irm ${siteOrigin()}/ebl-mcp.mjs -OutFile "$env:USERPROFILE\\.ebl\\ebl-mcp.mjs"`}
            />
            <p>
              Then register it as a stdio server that runs <code>node ~/.ebl/ebl-mcp.mjs</code>. For example, with Claude Code:
            </p>
            <CodeBlock label="terminal" code="claude mcp add --scope user ebl-local -- node ~/.ebl/ebl-mcp.mjs" />
            <p>It adds these tools:</p>
            <Table rows={MCP_TOOLS.map((t): Row => [t.name, t.body])} />
            <p>
              Builds take minutes, so <code>ebl_build_start</code> returns a job id immediately and the agent polls{" "}
              <code>ebl_build_status</code>. No single tool call blocks long enough to hit a client timeout.
            </p>
            <Sub>Safety</Sub>
            <ul className="list-disc space-y-2 pl-5">
              <li>Hosted: read only and stateless, no accounts, and it never sees secrets. Arguments are validated, and values starting with a hyphen are rejected.</li>
              <li>Local: commands run as an argument list, never through a shell, and Expo tokens and keystore passwords reach the CLI through environment variables and are redacted from everything returned to the agent.</li>
              <li><code>ebl config</code> and <code>ebl start --gui</code> are interactive, so neither server runs them. The agent will ask you to.</li>
              <li>The local <code>ebl_clean</code> is marked destructive, so clients that honor tool annotations ask before running it. Set <code>EBL_BIN</code> to point it at a specific <code>ebl</code> binary.</li>
            </ul>
          </Section>

          {/* ------------------------------------------------------------- disk space */}
          <Section id="disk-space" title="Freeing disk space">
            <p>
              The runner image alone is several GB, plus the Gradle and npm cache volumes and, if you used the GUI, two
              more images. <code>ebl clean</code> by itself only removes stopped build containers.{" "}
              <code>ebl clean --all</code> reclaims everything ebl left behind:
            </p>
            <ul className="list-disc space-y-2 pl-5">
              <li>the GUI containers and <code>ebl-network</code> (running ones are stopped first);</li>
              <li>the shared Gradle and npm cache volumes;</li>
              <li><strong>every</strong> runner, orchestrator and web image of any tag, previous versions included, not just <code>:latest</code>;</li>
              <li>dangling untagged images, which is what an old image becomes once a newer one is pulled over its tag. It asks first, because Docker cannot prove they came from ebl. <code>-y</code> answers yes.</li>
            </ul>
            <p>
              It then prints how much space it reclaimed. GUI build history and keystores are kept unless you add{" "}
              <code>--include-gui-data</code>. <code>ebl update</code> also deletes the image each pull replaces, so
              versions no longer accumulate. The next <code>ebl build</code> simply pulls what it needs again.
            </p>
            <CodeBlock
              label="bash"
              code={`ebl clean                # stopped build containers only
ebl clean --all          # everything, asks before touching dangling images
ebl clean --all -y       # no questions (the GUI data volume is still kept)`}
            />
          </Section>

          {/* ------------------------------------------------------------------ files */}
          <Section id="files" title="Files and Docker objects">
            <Sub>On your machine</Sub>
            <Table
              head={["Path", "What"]}
              rows={[
                ["~/.config/ebl/config.json", "Saved settings (Linux, macOS). On Windows: %APPDATA%\\ebl\\config.json. Mode 0600 on Linux and macOS."],
                ["~/.config/ebl/machine.key", "Machine local AES key used to encrypt secrets in config.json. Generated on first use, never leaves the machine."],
                ["~/.config/ebl/update-check.json", "Cache for the once a day new version check."],
                ["<project>/ebl_builds/", "Build artifacts, one folder per build, plus .build-counter."],
                ["<project>/.ebl-token", "Optional per project Expo token. Auto added to .gitignore."],
              ]}
            />
            <Sub>In Docker</Sub>
            <Table
              head={["Object", "What"]}
              rows={[
                ["41vi4p/expo-builder-local-runner", "The Android toolchain image. Required for builds."],
                ["41vi4p/expo-builder-local-orchestrator, ...-web", "The optional GUI images, only if you ran ebl start --gui."],
                ["expo-builder-local_gradle-cache, expo-builder-local_npm-cache", "Shared cache volumes that make later builds fast."],
                ["ebl-orchestrator, ebl-web, ebl-network", "GUI containers and their network."],
                ["ebl-orchestrator-data", "GUI data volume: build history, keystores, tokens. Kept by ebl stop and ebl clean --all."],
              ]}
            />
            <p>
              The orchestrator does not copy your projects. It asks the host Docker daemon to bind mount your project
              folder into a sibling build container, so your projects folder is mounted at the identical absolute path on
              both sides. If a path looks right but is reported missing, check that the configured folder is an absolute
              host path.
            </p>
          </Section>

          {/* --------------------------------------------------------------------- env */}
          <Section id="env" title="Environment variables">
            <Table
              head={["Variable", "Used by"]}
              rows={[
                ["EXPO_TOKEN", "ebl build: Expo access token for the eas engine."],
                ["EXPO_BUILDER_STORE_PASSWORD", "ebl build: keystore password (alternative to --store-password)."],
                ["EXPO_BUILDER_KEY_PASSWORD", "ebl build: key password (alternative to --key-password)."],
                ["NO_COLOR", "Disables colored output."],
                ["EBL_BIN", "Optional local MCP server: path to the ebl binary to drive. Default: ebl on PATH."],
              ]}
            />
          </Section>

          {/* ----------------------------------------------------------------- exit codes */}
          <Section id="exit-codes" title="Exit codes">
            <Table
              head={["Code", "Meaning"]}
              rows={[
                ["0", "Success."],
                ["1", "The operation failed (build error, Docker unreachable, declined prompt, and so on)."],
                ["2", "Usage error: unknown option, missing value, or an invalid combination of flags."],
                ["130", "A build was cancelled with Ctrl-C."],
              ]}
            />
          </Section>

          {/* ---------------------------------------------------------------- security */}
          <Section id="security" title="Security">
            <ul className="list-disc space-y-2 pl-5">
              <li>Both GUI services bind to <code>127.0.0.1</code> by default. The orchestrator&apos;s access to the Docker socket is root equivalent on your host, so do not expose its port beyond localhost without understanding that.</li>
              <li>The orchestrator only accepts browser requests from the GUI&apos;s own origin and refuses unexpected <code>Host</code> headers, so a website you visit cannot drive it through your browser (including via DNS rebinding). It has no login, though: any program running as you on this machine can still call it. If you reach it by another hostname, set <code>ALLOWED_HOSTS</code> and <code>CORS_ORIGIN</code>.</li>
              <li>An Expo token is only given to a build that uses it (the EAS engine), never to Gradle builds, and is kept out of the dependency install. Keystore paths must point at a real keystore file.</li>
              <li>Output from the build container is stripped of terminal control sequences before it reaches your terminal.</li>
              <li>Anything that looks like a secret in your <code>.env</code>, <code>eas.json</code> or <code>google-services.json</code> is redacted from streamed and stored build logs. That is a safety net, not a fix: rotate any secret that was already public.</li>
              <li><code>ebl config</code> saves to <code>config.json</code> (mode 0600) with the Expo tokens and the orchestrator key AES-256-GCM encrypted by a machine local key.</li>
              <li>Keystore passwords are encrypted at rest. The keystore file itself is stored as plain bytes inside Docker managed storage, because Gradle and EAS need a real file, and is deleted or kept out of your project at the end of a build.</li>
              <li>Each build runs in a fresh container that is removed afterwards. Release signing material never persists in your project folder.</li>
              <li>The release binaries and the APT repository are signed. Report security issues through the GitHub repository.</li>
            </ul>
          </Section>

          {/* ---------------------------------------------------------- troubleshooting */}
          <Section id="troubleshooting" title="Troubleshooting">
            <dl className="space-y-5">
              {TROUBLESHOOTING.map((t) => (
                <div key={t.q}>
                  <dt className="font-medium text-text">{t.q}</dt>
                  <dd className="mt-1">{t.a}</dd>
                </div>
              ))}
            </dl>
          </Section>

          {/* ----------------------------------------------------------------- uninstall */}
          <Section id="uninstall" title="Uninstall">
            <p>
              <strong>Run <code>ebl clean --all</code> first</strong> (with Docker still running). Removing the program
              does not touch Docker, so the images, cache volumes and leftover containers would otherwise stay on disk.
              Add <code>--include-gui-data</code> too if you also want the GUI&apos;s history and keystores gone.
            </p>
            <CodeBlock
              label="Linux (APT or .deb)"
              code={`ebl clean --all
sudo apt remove ebl
sudo rm -f /etc/apt/sources.list.d/ebl.list   # if you added the repository
rm -rf ~/.config/ebl                          # optional: saved settings and tokens`}
            />
            <CodeBlock
              label="Windows (PowerShell installer)"
              code={`ebl clean --all
& "$env:LOCALAPPDATA\\Programs\\ebl\\uninstall.ps1"`}
            />
            <p>
              If you used the ebl-setup installer on Windows, uninstall it from Settings, Apps. Your projects and{" "}
              <code>ebl_builds/</code> artifacts are never touched. Docker Desktop is left alone because other things may
              depend on it.
            </p>
          </Section>

          {/* ------------------------------------------------------------------ license */}
          <Section id="license" title="License">
            <p>
              expo-builder-local is free software released under the{" "}
              <a
                href={`${REPO_URL}/blob/main/LICENSE`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent hover:underline"
              >
                GNU General Public License, version 3
              </a>{" "}
              (GPL-3.0). In plain terms, you may use it for any purpose, study and change it, and share it and your
              changes, provided that distributed derivative works are released under the same license with their source.
              The license text in the repository is authoritative. This summary is not legal advice.
            </p>
            <Sub>What the license covers</Sub>
            <ul className="list-disc space-y-2 pl-5">
              <li>It covers this project: the ebl CLI, the orchestrator, the web GUI, the runner image recipe, the MCP server and these docs.</li>
              <li>It does <strong>not</strong> cover the apps you build. Your project and the APK or AAB files produced from it remain yours, under whatever license you choose.</li>
            </ul>
            <Sub>Third party software</Sub>
            <p>
              The runner image downloads and bundles other software, each under its own terms: Ubuntu, Node.js, OpenJDK 17,
              the Android SDK, build tools and NDK (Google&apos;s Android SDK license, accepted when the image is built), and
              eas-cli. Using Expo&apos;s cloud services through the EAS engine is subject to Expo&apos;s own terms.
            </p>
            <Sub>Disclaimer</Sub>
            <p>
              Provided as is, with no warranty. expo-builder-local is an independent project and is not affiliated with,
              endorsed by, or sponsored by Expo or Google.
            </p>
            <Sub>Credits and links</Sub>
            <p>
              Developed by 41vi4p. Source code, releases and issue tracker:{" "}
              <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
                {REPO_URL}
              </a>
              . See also the <a href="/about" className="text-accent hover:underline">About page</a>.
            </p>
          </Section>
        </div>
      </div>
    </div>
  );
}
