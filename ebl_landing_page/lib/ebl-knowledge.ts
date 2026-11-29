// Structured, read-only knowledge about the ebl CLI that the hosted MCP server (/mcp) serves
// to coding agents. Keep in sync by hand with cli/internal/commands/*.go usage text and the
// docs page when CLI flags change.

export interface CommandDoc {
  name: string;
  usage: string;
  summary: string;
  options: [flag: string, meaning: string][];
  notes?: string[];
}

export const COMMANDS: CommandDoc[] = [
  {
    name: "create",
    usage: "ebl create <path> <name> [--template <name>]",
    summary:
      "Scaffold a brand new Expo app named <name> inside directory <path> via npx create-expo-app. Runs on the host, not in Docker. Needs Node.js.",
    options: [["--template <name>", "Passed through to create-expo-app (template name or npm package)."]],
  },
  {
    name: "setup",
    usage: "ebl setup",
    summary:
      "One time: verify Docker is reachable (on Linux offers to install it, needs sudo) and pull the runner image. Never downloads the optional GUI images.",
    options: [],
  },
  {
    name: "config",
    usage: "ebl config",
    summary:
      "Interactive wizard (needs a human at a terminal): projects folder, default Expo token and per owner tokens, GUI ports. Only needed for the GUI or to save Expo tokens.",
    options: [],
    notes: ["Interactive. An agent should ask the user to run it, not run it itself."],
  },
  {
    name: "build",
    usage: "ebl build [path] [options]",
    summary:
      "Build an Expo project (SDK 56+) into a signed Android APK or AAB inside a disposable Docker container. Standalone: does not need setup, config or the GUI.",
    options: [
      ["--prod", "Shortcut for --artifact aab --profile production."],
      ["-a, --artifact <apk|aab>", "Artifact type. Default apk (aab with --prod)."],
      ["-p, --profile <name>", "eas.json profile. Default preview (production with --prod, or the project's first profile)."],
      ["-e, --engine <auto|gradle|eas>", "Default eas. gradle needs no Expo account and works offline once cached. auto uses eas only if eas.json and a token exist."],
      ["--release", "Sign with a real keystore. Requires --keystore and --key-alias."],
      ["--keystore <path>", "Path to a .jks or .keystore file."],
      ["--store-password <pw>", "Keystore password. Prefer env EXPO_BUILDER_STORE_PASSWORD."],
      ["--key-alias <alias>", "Key alias."],
      ["--key-password <pw>", "Key password. Prefer env EXPO_BUILDER_KEY_PASSWORD. Defaults to the store password."],
      ["--expo-token <token>", "Expo access token for the eas engine. Prefer env EXPO_TOKEN."],
      ["--json", "Print exactly one JSON result object on stdout; the log goes to stderr. Never prompts."],
      ["--logs", "Raw build log instead of the live dashboard."],
      ["--tui", "Interactive arrow key menus. Needs a real terminal; not for agents."],
      ["--runner-image <tag>", "Override the runner image. Default 41vi4p/expo-builder-local-runner:latest."],
      ["--gradle-cache-volume <n>", "Gradle cache volume name."],
      ["--npm-cache-volume <n>", "npm cache volume name."],
      ["--docker-socket <path>", "Docker socket path (ignored on Windows)."],
    ],
    notes: [
      "Artifacts land in <project>/ebl_builds/v<version>-build<n>/.",
      "Exit codes: 0 success, 1 failure, 2 usage error, 130 cancelled (Ctrl-C).",
      "Builds take 5 to 20+ minutes. Run them in the background and poll; do not block on one tool call.",
    ],
  },
  {
    name: "start",
    usage: "ebl start --gui",
    summary:
      "Run the optional web GUI (orchestrator + web containers). --gui is required. The first run shows the extra download (about 185 MB compressed) and asks for confirmation.",
    options: [["--gui", "Required. Confirms you want the GUI and its extra images."]],
    notes: ["Interactive confirmation. An agent should ask the user to run it."],
  },
  {
    name: "stop",
    usage: "ebl stop",
    summary: "Stop and remove the GUI containers. Build history and keystores are preserved.",
    options: [],
  },
  {
    name: "update",
    usage: "ebl update [--runner-image <tag>] [--orchestrator-image <tag>] [--web-image <tag>] [--docker-socket <path>]",
    summary:
      "Force refresh the runner image (and the GUI images only if already downloaded). Rebuilds the runner from scratch with no cache if pulling is impossible. Deletes the image each pull replaced.",
    options: [],
  },
  {
    name: "clean",
    usage: "ebl clean [--all] [--include-gui-data] [-y|--yes]",
    summary:
      "Remove stopped build containers. With --all also remove GUI containers and network, the Gradle and npm cache volumes, every ebl image of every version, and (after asking) dangling images; prints space reclaimed.",
    options: [
      ["--all", "Free everything ebl left behind. Refuses to run during a build."],
      ["--include-gui-data", "With --all: also delete the GUI data volume (history, keystores). Irreversible."],
      ["-y, --yes", "Answer yes to prompts (including removing dangling images machine wide)."],
    ],
    notes: ["Destructive with --all: the next build re-pulls several GB. Confirm with the user first."],
  },
  {
    name: "completion",
    usage: "ebl completion <bash|zsh|fish|powershell>",
    summary: "Print a shell completion script.",
    options: [],
  },
];

export interface Troubleshooting {
  symptom: string;
  keywords: string[];
  fix: string;
}

export const TROUBLESHOOTING: Troubleshooting[] = [
  {
    symptom: "ebl setup says Docker is not reachable after installing it",
    keywords: ["docker", "setup", "reachable", "permission", "socket", "group"],
    fix: "Log out and back in (or run `newgrp docker`) so the session picks up docker group membership, then re-run `ebl setup`.",
  },
  {
    symptom: "ebl build asks for an Expo token but an offline build is wanted",
    keywords: ["token", "expo", "eas", "prompt", "account", "offline"],
    fix: "ebl build defaults to the EAS engine. Use `--engine gradle` (no account) or `--engine auto`. For EAS, set EXPO_TOKEN, a .ebl-token file, or `ebl config`.",
  },
  {
    symptom: "ebl start prints a message and does nothing",
    keywords: ["start", "gui", "flag"],
    fix: "The GUI is opt in. Run `ebl start --gui`; it states the extra download size and asks before pulling anything.",
  },
  {
    symptom: "Build hangs at Install",
    keywords: ["hang", "install", "slow", "stuck", "node_modules"],
    fix: "The first build downloads the full node_modules; later builds reuse the shared npm and Gradle cache volumes and are much faster.",
  },
  {
    symptom: "eas build --local failed or credential errors",
    keywords: ["eas", "credentials", "token", "local", "failed"],
    fix: "The EAS engine needs a real Expo access token and a valid eas.json profile. Or switch to `--engine gradle`.",
  },
  {
    symptom: "Play Store rejects the AAB",
    keywords: ["play", "store", "aab", "signing", "keystore", "release", "rejected"],
    fix: "Build with `--release` and a real upload keystore. Debug signing is never accepted.",
  },
  {
    symptom: "Build fails or Docker crashes under load",
    keywords: ["memory", "oom", "crash", "ram", "wsl", "windows", "killed"],
    fix: "A cold build compiles native code for four CPU architectures; 16 GB RAM or more is recommended. On Windows, give Docker Desktop's WSL2 VM more memory.",
  },
  {
    symptom: "Out of disk space",
    keywords: ["disk", "space", "full", "storage", "clean", "images"],
    fix: "Run `ebl clean --all` (add `-y` to skip prompts). It removes caches and every old image version and reports the space reclaimed.",
  },
  {
    symptom: "Path is outside the configured allowed roots (GUI)",
    keywords: ["path", "allowed", "roots", "gui", "folder"],
    fix: "The projects folder saved by `ebl config` does not cover the chosen folder. Re-run `ebl config` with a parent folder that contains it.",
  },
  {
    symptom: "apt install ebl fails with a signature or NO_PUBKEY error",
    keywords: ["apt", "signature", "nopubkey", "gpg", "keyring"],
    fix: "Re-run the three APT setup commands (key, source list, apt update) or re-run install.sh.",
  },
  {
    symptom: "install.sh falls back to a tarball on Arch",
    keywords: ["arch", "pacman", "makepkg", "base-devel", "tarball"],
    fix: "Run as a regular user (makepkg refuses root) and install base-devel: `sudo pacman -S --needed base-devel`.",
  },
];

export const INSTALL: Record<string, string> = {
  debian:
    "curl -fsSL https://41vi4p.github.io/expo-builder-local/apt/pubkey.gpg | sudo gpg --dearmor -o /usr/share/keyrings/ebl-archive-keyring.gpg\n" +
    'echo "deb [arch=amd64 signed-by=/usr/share/keyrings/ebl-archive-keyring.gpg] https://41vi4p.github.io/expo-builder-local/apt stable main" | sudo tee /etc/apt/sources.list.d/ebl.list\n' +
    "sudo apt update && sudo apt install ebl",
  linux: "curl -fsSL https://raw.githubusercontent.com/41vi4p/expo-builder-local/main/install.sh | sh",
  windows: "irm https://raw.githubusercontent.com/41vi4p/expo-builder-local/main/windows/install.ps1 | iex   # PowerShell; needs Docker Desktop",
};

export const PLAYBOOK = `How to build an Expo app with ebl, as a coding agent with a shell:

1. Check it is installed:  ebl --version   (if missing: call ebl_install, run the commands, or ask the user)
2. Check Docker:           docker info     (if not running, tell the user to start Docker)
3. One time:               ebl setup       (pulls the multi GB runner image; takes a while the first time)
4. Get the exact command:  call ebl_build_command with the project path and options
5. Run it IN THE BACKGROUND (builds take 5-20+ minutes), redirect stdout to a file, e.g.
     ebl build <path> --json > /tmp/ebl-result.json 2> /tmp/ebl-build.log &
   then poll: tail the log, and wait for the process to exit. Never block a single tool call on it.
6. Read /tmp/ebl-result.json: {"success":true,"artifactPath":...,"sizeBytes":...,"sha256":...} or {"success":false,"error":...}.
7. On failure read the last ~200 lines of the log and call ebl_troubleshoot with the symptom.
8. Never put tokens or keystore passwords on the command line or in chat: use the environment variables
   EXPO_TOKEN, EXPO_BUILDER_STORE_PASSWORD, EXPO_BUILDER_KEY_PASSWORD (the user sets them).
9. ebl config and ebl start --gui are interactive: ask the user to run those themselves.
10. To cancel a running build, send the ebl process SIGINT (same as Ctrl-C).`;
