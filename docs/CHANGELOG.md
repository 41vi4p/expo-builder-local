# expo-builder-local - Changelog

Version history for the orchestrator + GUI (versioned together - see
[../CLAUDE.md](../CLAUDE.md#-version-management)). Most recent first.

## v0.34.0 - Security: fixes for the 20 findings of the Claude Security scan

**Date:** 2026-11-30
**Type:** Security

Orchestrator:
- **Wildcard CORS and DNS rebinding** (F1, F2, F3, F6, F8, F13): CORS now defaults to the GUI's own
  origin (`http://localhost:<WEB_PORT>`, `127.0.0.1`), not `*`; `ebl start`, `docker-compose.yml`
  and `.env.example` no longer set `*`. New request guard (`util/requestGuard.ts`) refuses a foreign
  `Host` header (ALLOWED_HOSTS, default loopback names) and any foreign browser `Origin`, which also
  stops CORS-"simple" cross-site requests (multipart POST) and WebSocket upgrades. The default bind is
  127.0.0.1 outside the containers (`HOST=0.0.0.0` is set explicitly there). The never-read
  `ALLOW_INSECURE_NO_AUTH` flag is removed.
- **Crashes** (F11, F12): the `/ws` upgrade handler survives a malformed request target, socket and
  WebSocket errors have listeners, incoming frames are capped at 1 KiB, and builds left active by a
  crash are marked failed at startup so they no longer block their project.
- **Keystore upload DoS** (F13, F17): 1 MiB limit, one file, at most 50 keystores, keystore file types only.
- **Expo token exposure** (F4): the token is only resolved and injected when the engine uses it (EAS, or
  auto with an eas.json); Gradle builds never receive one.

CLI:
- **Expo token** (F5, F7): resolved only for engines that need it; `.ebl-token` must be a small regular
  file (a symlink to e.g. an SSH key is refused).
- **Terminal escapes** (F14, F16): new `internal/termsafe` strips control sequences from everything the
  build container reports (@@ERROR/@@ENGINE/@@PHASE/@@BUILD_NUMBER, artifact path) and from raw log lines
  (SGR colours kept), and from `--tui` menu entries; eas.json profile names with control characters
  are ignored.
- **Secrets on the command line** (F15): `--store-password`, `--key-password`, `--expo-token` still work
  but now warn and point at the environment variables.
- **Artifact oracle** (F18): the reported artifact must resolve inside `<project>/ebl_builds`.
- **Config dir mode** (F19): the update-check cache creates the config dir 0700 (file 0600), and
  `config.Save` tightens an existing one.
- **Keystore mounts** (F10): only a small regular file with a keystore extension is bind mounted.

Other: runner entrypoint clears `init.d`/`gradle.properties` from the shared Gradle cache before each
build and keeps `EXPO_TOKEN` out of `npm ci`/`npm install` (F9, partial: a per-project cache volume is
the stronger fix); the local MCP server only accepts keystore-type files (F10).

**Not fixed:** F20 (Windows named pipe server identity check, needs real Windows to verify); there is
still no login on the orchestrator, so a local program running as you can call it; the legacy
`cli-cpp-legacy/` tree (dead code, the scan suggests deleting it) was left alone.

**Files modified:** `orchestrator/src/{server,config}.ts`, `orchestrator/src/util/requestGuard.ts`, `orchestrator/src/routes/keystores.ts`, `orchestrator/src/store/db.ts`, `orchestrator/src/build/manager.ts`, `orchestrator/src/docker/runner.ts`, `cli/internal/{termsafe,commands,detect,tuimenu,updatecheck,config}`, `cli/internal/commands/start.go`, `docker/runner/build-entrypoint.sh`, `docker-compose.yml`, `.env.example`, `ebl_landing_page/public/ebl-mcp.mjs`, `ebl_landing_page/app/docs/page.tsx`

## v0.33.0 - Hosted MCP endpoint: add one URL to a coding agent, nothing to download

**Date:** 2026-11-30
**Type:** Feature

- The landing page now serves a **hosted MCP server at `/mcp`** (Next.js route handler,
  Streamable HTTP, stateless, JSON responses; deploys on Vercel as-is). Coding agents add it
  by URL only: `claude mcp add --transport http ebl <site>/mcp`, plus config snippets for
  OpenCode, Codex CLI, Gemini CLI, Cursor, VS Code, Windsurf, Claude Desktop and generic clients.
- It cannot run builds (that needs the user's Docker, folders and keystores), so it is a read
  only "ebl expert": `ebl_playbook`, `ebl_build_command` (composes the exact shell-safe command,
  env vars to set, background run and JSON result shape), `ebl_command_reference`,
  `ebl_install`, `ebl_troubleshoot`, `ebl_clean_plan`. The agent runs the commands in its own
  shell. It never receives secrets; tools only name the environment variables to set.
- The earlier download-a-file server (`/ebl-mcp.mjs`, which executes builds as background jobs)
  is kept as an **optional local mode** in the installer toggle and docs.
- Home page and docs lead with the URL-only install. The installer is just a coding agent
  picker (no Linux/Windows or hosted/local switches); the optional local server is documented as
  plain download commands on the docs page, whose domain is filled in at build time from
  `VERCEL_PROJECT_PRODUCTION_URL` (or `NEXT_PUBLIC_SITE_URL`).
- Tests: `mcp/remote.test.mjs` (protocol, tools, validation, shell quoting incl. `~/` paths);
  `npm run test:mcp` now runs 14 tests. Also verified over real HTTP against `next start`
  (initialize, notification 202, tools/list, tools/call, GET 405, bad JSON, CORS preflight).
- Keep `lib/ebl-knowledge.ts` in sync by hand with the CLI's usage text when flags change.

**Files modified:** `ebl_landing_page/app/mcp/route.ts`, `lib/mcp-remote.ts`, `lib/ebl-knowledge.ts`, `lib/mcp.ts`, `components/McpInstall.tsx`, `app/page.tsx`, `app/docs/page.tsx`, `app/about/page.tsx`, `mcp/remote.test.mjs`, `tsconfig.json`

## v0.32.0 - Full docs rewrite, Node 26 LTS, dependency upgrades

**Date:** 2026-11-30
**Type:** Enhancement

- **Landing page docs** rewritten as proper project documentation: overview, requirements,
  installation, quick start, a full reference for every command and flag (create, setup,
  config, build, start/stop, update, clean, completion), build engines, build output, Expo
  accounts, signing, GUI, MCP server, disk space, files and Docker objects, environment
  variables, exit codes, security, troubleshooting, uninstall and a License section (GPL-3.0).
  Removed outdated content (the default engine is `eas`, not auto; `ebl start` needs `--gui`;
  setup pulls only the runner image; the CLI is Go, not C++). The About page got the same fixes
  plus license details.
- **Em dashes removed** from all landing page copy, code comments and the served MCP file.
- **Node 26 LTS**: `ebl_landing_page` is pinned via `.nvmrc` and `engines` (Vercel builds it).
  The `expo-builder-gui` CI job moved from Node 22 to 26 and now also runs lint. The orchestrator and web Dockerfiles moved from
  `node:22-alpine` to `node:26-alpine` (both images built and smoke tested). The runner image
  keeps tracking NodeSource's rolling LTS.
- **Workflow actions** upgraded: checkout v4 to v7, setup-node v4 to v7, setup-go v5 to v7,
  docker buildx v3 to v4, login v3 to v4, metadata v5 to v6, build-push v6 to v7.
- **Dependencies** upgraded to latest in all three npm projects, majors included: React 19.3,
  Tailwind 4.3.5, three 0.187, ESLint 10, `@types/node` 26, recharts 3 (GUI tooltip types
  adapted), xterm 6, and in the orchestrator `better-sqlite3` 13 (needed for Node 26),
  `dockerode` 5, `@fastify/cors` 11, `@fastify/multipart` 10, `dotenv` 18. TypeScript is held at
  6.0.3 because `typescript-eslint` does not support 7.x yet. The orchestrator tsconfig moved to
  `node16` module resolution (the old `node10` mode is deprecated in TS 6). `npm audit` is
  clean in all three projects.
- GUI lint is now clean (typed the three `catch (err: any)` blocks).

**Files modified:** `ebl_landing_page/app/docs/page.tsx`, `app/about/page.tsx`, `app/page.tsx`, `app/download/page.tsx`, `components/*`, `lib/mcp.ts`, `public/ebl-mcp.mjs`, `.nvmrc`, `.github/workflows/*.yml`, `orchestrator/Dockerfile`, `orchestrator/tsconfig.json`, `expo-builder-gui/Dockerfile`, all three `package.json`/`package-lock.json`

## v0.31.0 - Landing page: MCP server for coding agents, refreshed docs

**Date:** 2026-11-30
**Type:** Feature

- **MCP server** served from the landing page at `/ebl-mcp.mjs` (`ebl_landing_page/public/ebl-mcp.mjs`):
  a single-file, zero-dependency stdio server (Node 18+) that drives the installed `ebl` CLI.
  Tools: `ebl_build_start/status/logs/cancel/list` (builds are background jobs - they outlast
  any client's tool-call timeout), `ebl_create`, `ebl_setup`, `ebl_update`, `ebl_clean`,
  `ebl_stop`, `ebl_version`, `ebl_help`. Hardened: argv-only spawn (no shell), values starting
  with `-` rejected, secrets passed via env and redacted from output, child stdin closed so
  prompts can't hang. `ebl config` / `ebl start --gui` are interactive and intentionally not exposed.
- **Home page**: new "Let your coding agent build the app" section with per-agent install
  snippets (Claude Code, OpenCode, Codex CLI, Gemini CLI, Cursor, VS Code, Windsurf, Claude
  Desktop, generic) and a Linux/macOS vs Windows toggle; the download URL uses the site's own origin.
- **Docs page**: new "MCP server" and "Freeing disk space" sections; command table updated for
  `setup` (runner image only), `start --gui`, `update`, `clean --all`, and `build --json/--tui`.
- Automated tests for the server (`npm run test:mcp`, against a fake `ebl`): protocol
  negotiation, job lifecycle, failure, cancel, secret redaction, input validation, missing binary.
- Keep the tool list in `lib/mcp.ts` / `public/ebl-mcp.mjs` in sync by hand when CLI flags change.

**Files modified:** `ebl_landing_page/public/ebl-mcp.mjs`, `ebl_landing_page/lib/mcp.ts`, `ebl_landing_page/components/McpInstall.tsx`, `ebl_landing_page/app/page.tsx`, `ebl_landing_page/app/docs/page.tsx`, `ebl_landing_page/mcp/*`, `ebl_landing_page/package.json`

## v0.30.0 - CLI: Go vulnerability fixes, and `ebl clean --all` really frees the space

**Date:** 2026-11-30
**Type:** Security

- **Go vulnerabilities:** `govulncheck` reported 46 stdlib vulns (old toolchain) plus
  `golang.org/x/sys` GO-2026-5024. Bumped `go` 1.22 -> 1.26.0 with `toolchain go1.26.11`
  (CI's `setup-go` honors it; fixes the last net/http + crypto/x509 findings),
  `x/sys` 0.28 -> 0.50, `x/term` 0.27 -> 0.48, `go-winio` 0.6.2 -> 0.6.4.
  `govulncheck ./...` now reports nothing (linux + windows). Arch `makedepends` -> `go>=1.26`.
- **`ebl clean --all`** now also: removes the GUI containers (`ebl-web`/`ebl-orchestrator`)
  and `ebl-network`; removes the runner/orchestrator/web images by *repository*, so
  previous versions' tags go too (previously only the current `:latest`); offers to
  remove dangling untagged images (old versions orphaned by a re-pull; `-y` skips the
  prompt); prints reclaimed space. New `--include-gui-data` deletes the GUI data
  volume (history/keystores) after confirmation - never touched otherwise.
- **`ebl update`** deletes the image each pull replaced instead of leaving it dangling.

**Files modified:** `cli/go.mod`, `cli/go.sum`, `cli/internal/dockerapi/cleanup.go`, `cli/internal/commands/clean.go`, `update.go`, tests, `packaging/arch/PKGBUILD`, `README.md`

## v0.29.0 - CLI stays lite: GUI images only on `ebl start --gui`, after confirmation

**Date:** 2026-11-30
**Type:** Feature

CLI-only users no longer download the orchestrator/web GUI images at all.

- `ebl setup` pulls only the runner image (previously also orchestrator + web).
- `ebl start` now requires `--gui`; without it, it prints a hint and exits 1 without
  touching Docker. Unknown options exit 2.
- With `--gui`, if either GUI image isn't cached locally, the CLI shows the extra
  download size (~185 MB compressed) and asks for confirmation (default No) before
  pulling anything; declining downloads nothing. If already cached, the existing
  "check for a newer image?" prompt applies.
- `ebl update` refreshes the GUI images only if they're already on the machine.
- **Breaking-ish:** scripts that ran plain `ebl start` must now pass `--gui`.
- Shell completion scripts are unchanged (`--gui` isn't completed yet).

**Files modified:** `cli/internal/commands/start.go`, `setup.go`, `update.go`, `config.go`, `start_test.go`, `cli/cmd/ebl/main.go`, `README.md`

## v0.28.5 - Security: patch npm audit vulnerabilities in GUI and landing page

**Date:** 2026-11-30
**Type:** Security

`npm audit` reported 12 vulnerabilities (1 critical, 4 high, 7 moderate) in both
`expo-builder-gui` and `ebl_landing_page`; both now report 0.

- **Next.js 16.3.4 -> 16.4.6** (exact-pinned, with `eslint-config-next` aligned):
  fixes the critical advisories - unauthenticated RCE in image optimization and
  `use cache`, SSRF, cache leaks, Server Actions DoS.
- `npm audit fix` bumped transitive deps: `sharp`, `source-map-js`, `zod`,
  `brace-expansion`, `minimatch`.
- **Landing page**: added security headers in `next.config.ts` (HSTS,
  `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`,
  `Cross-Origin-Opener-Policy`) and disabled `X-Powered-By`.
- The version files were one release behind v0.28.4's changelog entry (0.28.3), so
  this bump goes 0.28.3 -> 0.28.5 to land on an unused number.
- The `orchestrator/` package was not audited in this change.

**Files modified:** `expo-builder-gui/package.json`, `expo-builder-gui/package-lock.json`, `ebl_landing_page/package.json`, `ebl_landing_page/package-lock.json`, `ebl_landing_page/next.config.ts`

## v0.28.4 - Fix: CI test suite on Windows and byte-for-byte fixtures

**Date:** 2026-09-10
**Type:** Fix

The `CI` workflow's `linux-cli-build` and `windows-cli-build` jobs had both been
failing since the Go migration (v0.28.0); this makes `go test ./...` green on
both runners.

- **`TestMatchesCppOutputByteForByte` (Linux + Windows)**: the v0.28.3 "─ Build
  Log ─" header made the dashboard's output diverge from the checked-in fixture.
  Updated `cli/internal/buildstatusview/testdata/cpp_render_output.txt` to match.
- **CRLF-translated fixtures (Windows)**: `TestMatchesCppOutputByteForByte` and
  `TestCompletionScriptsMatchCppByteForByte` compare generated `\n` output against
  checked-in fixtures; on the Windows runner git's default `core.autocrlf=true`
  rewrote those fixtures to `\r\n` on checkout, so the byte-for-byte comparison
  failed. Added a repo-root `.gitattributes` (`* text=auto eol=lf`) so every text
  file stays LF on all platforms - also protects the runner image's shell scripts.
- **Docker integration tests (Windows)**: `dockerapi`/`commands` integration tests
  pull `alpine:3.20`, which the Windows runner's Docker daemon (Windows-container
  mode) can't resolve (`no matching manifest for windows/amd64`). Added a
  `dockerapi.Client.DaemonOS()` helper (reads `/info`'s `OSType`) and made the
  three `requireDocker*` test helpers `t.Skip` when the daemon isn't Linux - a
  plain `Ping` succeeds in both modes, which is why they didn't skip before.
- **`hostprocess` tests (Windows)**: hard-coded `/bin/sh` invocations returned exit
  127 (and one hung until the 10-minute test timeout). Replaced with small
  `runtime.GOOS`-aware helpers (`cmd /c` on Windows, `/bin/sh -c` elsewhere; `ping`
  as the Windows sleep since `timeout` aborts under redirected stdin). Made the
  working-directory assertion resolve symlinks and compare case-insensitively.

**Files modified:** `cli/internal/dockerapi/dockerapi.go`,
`cli/internal/dockerapi/dockerapi_integration_test.go`,
`cli/internal/commands/build_integration_test.go`,
`cli/internal/commands/start_test.go`,
`cli/internal/hostprocess/hostprocess_test.go`,
`cli/internal/buildstatusview/testdata/cpp_render_output.txt`, `.gitattributes`

## v0.28.3 - Fix: TUI dashboard terminal clearing

**Date:** 2026-09-10
**Type:** Fix

- **Root cause**: The initial screen clear happened before `ensureRunnerImage` (docker pull), so the pull progress output would fill the screen after the clear. When the dashboard started rendering, it didn't know how many lines were on screen from the pull, causing subsequent redraws to add new lines instead of replacing in-place.
- **Fix**: Added a second clear screen right before the dashboard starts (after `ensureRunnerImage` completes but before the first render), ensuring a completely clean slate. Initial status messages now also suppress in dashboard mode so they don't duplicate.
- **Log display**: Adjusted visible log lines to 8 (down from 15) for a more compact, professional appearance while still showing meaningful build context.

**Files modified:** `cli/internal/commands/build_run.go`

## v0.28.2 - Enhancement: Professional TUI dashboard

**Date:** 2026-09-10
**Type:** Enhancement

- **Initial screen clear**: Default `ebl build` now clears the terminal on start, eliminating clutter from the `docker pull` output and image check phase (before, old output stayed visible and new dashboard frames redrawed over it).
- **More log context**: Increased visible build log lines in the dashboard from 6 → 15, so users see more build history without logs scrolling away instantly. Logs still continue to feed through in real-time as the build progresses.
- **Ctrl-C cleanup**: Improved cancellation handling with a 10-second timeout for graceful container removal, plus explicit feedback when the container is successfully stopped and removed (instead of silent cleanup that left users unsure if Ctrl-C worked).
- **Visual polish**: Added "Build Log" section header for better visual separation between stats and logs, matching professional developer TUI conventions.

**Files modified:** `cli/internal/buildstatusview/buildstatusview.go`, `cli/internal/commands/build_run.go`

## v0.28.1 - Fix: Windows CI/release jobs failed to build ebl.exe

**Date:** 2026-09-10
**Type:** Fix

- **Root cause**: `.github/workflows/ci.yml`'s `windows-cli-build` job and
  `release.yml`'s `windows-build-and-publish` job both ran `goversioninfo`
  from the `cli/` directory, passing `cmd/ebl/versioninfo.json` as the
  config path. `goversioninfo` resolves that file's `IconPath` field
  (`"ebl.ico"`) relative to its own *working directory*, not relative to
  the json file's location - so it looked for `cli/ebl.ico` (which doesn't
  exist) instead of `cli/cmd/ebl/ebl.ico`, and failed with `error writing
  syso: ebl.ico: open ebl.ico: The system cannot find the file specified.`
  Caught on the real `v0.28.0` tag push: the Windows job of both `ci.yml`
  and `release.yml` failed at the "Build ebl.exe"/icon-generation step,
  while every Linux job passed.
- **Fix**: both workflows now run the `goversioninfo` command from
  `cli/cmd/ebl/` with bare filenames, matching what `cmd/ebl/main.go`'s own
  `//go:generate` comment specified correctly all along - the workflow
  steps were just written to invoke it differently.
- Also fixed a secondary, non-fatal but noisy issue on every job: all four
  `actions/setup-go` steps logged `Restore cache failed: Dependencies file
  is not found ... Supported file pattern: go.sum`, since `go.sum` lives at
  `cli/go.sum`, not the repo root the action defaults to. Added
  `cache-dependency-path: expo-builder-local/cli/go.sum` to each.

**Files modified:** `.github/workflows/ci.yml`, `.github/workflows/release.yml`

## v0.28.0 - The `ebl` CLI is now Go, not C++

**Date:** 2026-09-10
**Type:** Refactor

- **Full rewrite of `cli/` from C++17/CMake to a single pure-Go module**
  (`github.com/41vi4p/expo-builder-local/cli`) - external behavior is
  unchanged (every subcommand, flag, config file format, and completion
  script matches the old binary byte-for-byte where it matters - encrypted
  `config.json`/`machine.key` round-trip identically, so existing users'
  saved tokens/config keep working with no migration step), which is why
  this ships as a MINOR bump rather than a MAJOR one despite touching every
  file in the CLI.
- Three vetted dependencies replace what libcurl/OpenSSL/hand-rolled Windows
  code used to cover: `golang.org/x/term` (raw terminal mode, hidden
  password input, TTY detection), `golang.org/x/sys` (Windows registry,
  console mode), and `github.com/Microsoft/go-winio` (the
  `\\.\pipe\docker_engine` named-pipe dialer - the same library Docker and
  Kubernetes use for this). Everything else is stdlib: `encoding/json`,
  `net/http` + a Unix-socket dialer, `crypto/aes`+`crypto/cipher`,
  `archive/tar`, `os/exec`, and `//go:embed` to bundle `docker/runner/`
  directly into the binary (no more runtime self-exe-relative asset lookup,
  and no separate `share/` tree in any package - `.deb`, Arch, and Windows
  installer all just ship one static binary now).
- Goroutines + channels (`os/signal.Notify` + a `buildFinished` channel)
  replace the old `std::thread`/`std::atomic`/signal-handler plumbing for
  build cancellation; `os/exec` replaces the manual `fork`/`exec`/`pipe` and
  `CreateProcess`/`CreatePipe` branches in the old process-streaming code.
- Verified via real-Docker integration tests (synthetic "fake runner" images
  emitting the real `@@PHASE:`/`@@PROGRESS:`/`@@ENGINE:`/`@@ARTIFACT:`/
  `@@BUILD_NUMBER:` marker protocol), real-pty-driven tests for every
  raw-terminal-mode code path (arrow-key menu, live dashboard, hidden
  password prompts), and byte-for-byte cross-checks against small C++
  harnesses compiled from the actual (not-yet-removed) old source, for the
  crypto/config-store wire format, all four shell completion scripts, the
  build-status dashboard's rendering, and the host-info OS-version string.
- **Packaging/CI cutover**: `.deb` now built with `CGO_ENABLED=0 go build` +
  [`nfpm`](https://github.com/goreleaser/nfpm) (no more `dpkg-shlibdeps`
  auto-detection needed - a static binary declares zero runtime deps, so
  `depends: []`); `packaging/arch/PKGBUILD` now depends on `go` instead of
  `cmake`+`curl`+`openssl`; the Windows build drops vcpkg/MSVC entirely
  (`go build` + `goversioninfo` for the icon/version resource, replacing
  CMake's automatic `rc.exe` invocation); `ci.yml`'s two CLI jobs now run
  `go build`/`go vet`/`go test ./...` on Linux and Windows instead of
  CMake/vcpkg/ctest.
- The C++ source is preserved (not deleted) at `cli-cpp-legacy/` via a plain
  git rename, kept around until a real release has shipped through this new
  Go pipeline and been confirmed working - it will be removed in a
  follow-up once that's done, not as part of this change.
- `cli/VERSION` (a plain text file) replaces `cli/CMakeLists.txt`'s
  `project(... VERSION ...)` as the canonical version source, read via
  `-ldflags -X main.version=$(cat cli/VERSION)` at build time.

**Files modified:** entire `cli/` tree (new Go module, ~80 files);
`cli-cpp-legacy/` (renamed from the old `cli/`, unmodified);
`.github/workflows/ci.yml`, `.github/workflows/release.yml`; `Makefile`;
`packaging/arch/PKGBUILD`, `packaging/arch/.SRCINFO`; `packaging/deb/nfpm.yaml`
(new); `windows/install.ps1`, `windows/installer/ebl.iss`; `install.sh`,
`docker-compose.yml`, `scripts/publish-images.sh`,
`docker/runner/build-entrypoint.sh` (comment references only);
`docs/RELEASING.md`, `docs/APT_REPO_SETUP_GUIDE.md`, `../CLAUDE.md`;
`orchestrator/package.json`, `expo-builder-gui/package.json` (version bump)

## v0.27.1 - Fix: build-tool spinners were corrupting the live dashboard's log tail

**Date:** 2026-09-10
**Type:** Fix

- **Root cause**: some build-tool spinners (npm's own included) animate by
  writing raw cursor-reposition/erase codes (`ESC[1G`/`ESC[0K`) between frames
  instead of `\r`/`\n` - so a whole burst of spinner frames arrives in
  `onChunk` as one single "line" packed with those control codes. The
  dashboard's recent-log-lines tail printed that unmodified as part of its own
  redraw-in-place frame, which means those codes executed for real: they moved
  the cursor and erased text *inside the frame we'd just painted*, so the log
  tail appeared to show nothing at all rather than garbled text - reported as
  "I can't see any logs" while watching a real build hang in `npm install`.
- **Fix**: new `stripAnsiEscapes()` helper in `build.cpp` - strips CSI
  sequences (`ESC [ ... final-byte`), OSC sequences (`ESC ] ... BEL/ST`), and
  stray C0 control bytes (tabs kept) before a line is pushed into
  `recentLogLines`/`fullLogBuffer`. A line that's pure spinner noise strips
  down to nothing and is skipped rather than shown as a blank line; a line
  with real text alongside spinner/color codes (e.g. an `npm warn` line
  printed right after a spinner burst) now shows its actual readable content.
  Raw `--logs` passthrough is untouched by this - spinners are supposed to
  animate normally there, since that's a real terminal stream, not a
  cursor-managed dashboard frame.

**Files modified:** `cli/src/commands/build.cpp`

## v0.27.0 - New: `ebl create` scaffolds a new Expo app

**Date:** 2026-09-10
**Type:** Feature

- **New `ebl create <path> <name> [--template <name>]`** - scaffolds a
  brand-new Expo app via `npx create-expo-app`, so the CLI now covers the
  whole lifecycle from a blank folder through to a signed build, not just
  building an app that already exists. `ebl create . myapp` creates
  `./myapp`, matching `npx create-expo-app`'s own convention.
- **Runs directly on the host, never inside Docker** - a deliberate design
  decision: scaffolding doesn't need anything a disposable build container
  provides (Android SDK, JDK, Gradle), so there's no reason to pull/start one
  just to run `npx`. Only `ebl build` actually needs a container.
- Validates `<path>` exists and `<path>/<name>` doesn't already exist before
  running anything, streams `create-expo-app`'s own output live rather than
  buffering it, and gives a clear "install Node.js from https://nodejs.org"
  message instead of a raw exit code if `npx` isn't on `PATH` (detected via
  the same exit-127 "command not found" convention every POSIX shell uses).
  Prints next-step guidance (`cd`, `ebl setup`, `ebl build .`) on success.
- New `cli/src/host_process.{hpp,cpp}` - a streaming host-subprocess runner
  extending `metrics.cpp`'s existing `runCommandCapture` fork/execvp/pipe
  (POSIX) and CreateProcess/CreatePipe (Windows) skeleton, but streaming
  combined stdout+stderr live via a callback instead of buffering until exit.
- Wired into `main.cpp`, shell completions (all four scripts), and the
  README's command reference/quick-start.

**Files modified:** `cli/src/host_process.hpp` (new), `cli/src/host_process.cpp`
(new), `cli/src/commands/create.hpp` (new), `cli/src/commands/create.cpp` (new),
`cli/src/main.cpp`, `cli/src/commands/completion.cpp`, `cli/CMakeLists.txt`,
`README.md`

## v0.26.1 - Fix: `ebl build` dashboard's progress bar stuck at 0% during gradle/eas

**Date:** 2026-09-10
**Type:** Fix

- **Root cause**: `build-entrypoint.sh` only ever emits `@@PROGRESS:` once, right
  as a phase finishes, for `setup`/`install`/`prebuild`/`collect` - it never
  emits it at all during `gradle` or `eas`, the two phases that actually take
  minutes. The dashboard's old handler also unconditionally zeroed
  `progressPercent` on every `@@PHASE:` change, with nothing to bring it back up
  until a `@@PROGRESS:` line arrived - which, for those two phases, never
  happened. Net effect: the progress bar sat at 0% for the entire gradle/eas
  phase, then jumped straight to 100%.
- **Fix**: new `BuildProgressTracker` (`cli/src/build_progress_tracker.{hpp,cpp}`),
  a direct C++ port of the GUI path's already-working
  `orchestrator/src/build/progress.ts`. Blends three signals into one
  monotonic 0-100 percent: fixed per-phase weights driven by `@@PHASE:`/
  `@@PROGRESS:` markers, Gradle's own live `NN% EXECUTING/CONFIGURING/
  INITIALIZING` console line (available because the build container gets a
  real TTY and Gradle runs with `--console=rich` - both already true, just
  never parsed), and a short list of recognizable milestone strings in
  `eas build --local`'s own output (eas-cli never prints a live percentage the
  way Gradle does). ETA is explicitly out of scope - `progress.ts`'s `eta()`
  needs a local build-history SQLite lookup the CLI has no equivalent of.
- Wired into `build.cpp`'s `onChunk`: every line (marker or not) is fed through
  `handleLine()`, so the Gradle/EAS regex matching actually sees real
  build-tool output, not just markers.
- New `cli/tests/test_build_progress_tracker.cpp` (13 cases): phase
  transitions land on the right base percent, `@@PROGRESS:` blends correctly
  within a phase's budget, the Gradle regex advances the needle, EAS
  milestones step forward in order and never backward, percent never
  decreases even if a line implies a lower value, and unrelated/malformed
  lines are ignored rather than guessed at.

**Files modified:** `cli/src/build_progress_tracker.hpp` (new),
`cli/src/build_progress_tracker.cpp` (new),
`cli/tests/test_build_progress_tracker.cpp` (new), `cli/src/commands/build.cpp`,
`cli/CMakeLists.txt`, `cli/tests/CMakeLists.txt`

## v0.26.0 - Live dashboard is now the default; `--status` replaced by `--logs`

**Date:** 2026-09-10
**Type:** Feature

- **`ebl build` now shows the live, redrawing dashboard by default** - no flag
  needed. Plain `ebl build .` or `ebl build . --prod` both get current phase,
  progress bar, elapsed time, and CPU/memory usage automatically, based on
  direct user feedback that the dashboard was the view people wanted to see
  every time, not just when they remembered to ask for it.
- **New `--logs` flag** is the explicit opt-out, restoring the full raw
  streamed build log (what `ebl build` always showed before `--status`
  existed). `--json` already implies raw log output on stderr regardless, so
  `--logs` is redundant rather than conflicting when combined with it.
- **`--status` is now a silent no-op**, kept only so scripts/aliases that
  already adopted it in v0.24.0/v0.25.0 don't start erroring - it's not
  advertised in `--help` or shell completions going forward.
- **Silent, warning-free fallback**: when stdout isn't a real terminal (piped
  to a file, redirected in CI), the dashboard silently falls back to the raw
  log - no warning text, since this is now the ordinary/expected case rather
  than a requested feature quietly failing. Matches `color.hpp`'s own
  existing convention for disabling ANSI output on a non-TTY.
- **Removed the CPU/Memory sparkline graphs** from the dashboard (explicitly
  requested) - the CPU/Memory lines now show only the current value, no
  trailing ASCII history graph. `BuildStatusState`'s `cpuHistory`/
  `memPercentHistory` deques and `render()`'s `renderSparkline()` helper are
  both gone; the status-polling thread no longer records any history either.
- **`--logs` also fixes a longstanding cosmetic wart**: `@@PHASE:`/
  `@@PROGRESS:`/etc. marker lines used to leak through into the raw log as
  literal text (the raw passthrough used to write bytes immediately, before
  they were even scanned for markers). The passthrough is now line-buffered
  and marker lines are filtered out either way, dashboard or `--logs`.
- **Confirmed, no code change needed**: multiple flags together (e.g.
  `ebl build . --status --prod`) already worked correctly - `parseArgs` is a
  flat loop with independent per-flag branches and no shared state to
  interfere.

**Files modified:** `cli/src/commands/build.cpp`, `cli/src/build_status_view.hpp`,
`cli/src/build_status_view.cpp`, `cli/src/commands/completion.cpp`, `README.md`

## v0.25.0 - `ebl build --tui`: arrow-key interactive setup

**Date:** 2026-09-10
**Type:** Feature

- **New `--tui` flag on `ebl build`** - an interactive, arrow-key-driven
  setup wizard: pick artifact type, build profile (from `eas.json`'s profile
  list when present, free text otherwise), engine, and signing mode from
  navigable menus (Up/Down to move, Enter to select, Escape/Ctrl-C to
  cancel), then (if release signing) prompts for the keystore path and
  passwords, shows a confirmation summary, and builds - with `--status`'s
  live dashboard turned on automatically, so the flag combination "interactive
  setup, then a nice view of the build itself" doesn't need two flags. Any
  `--artifact`/`--profile`/`--engine`/`--release` also passed on the command
  line become that menu's pre-selected default rather than being ignored.
  Needs a real terminal on *both* stdin and stdout - unlike `--status`, there
  is no sensible fallback for a menu with nowhere to read a keypress from, so
  this fails outright (not silently) if either is piped/redirected. Can't be
  combined with `--json`.
- **Genuinely cross-platform, not Linux-only** - new `tui_input.{hpp,cpp}`
  reads a single raw keypress with a POSIX branch (raw `termios` mode) and a
  Windows branch (`_getch()`), the exact same platform-split pattern
  `prompt.cpp`'s hidden-password input already uses. The Windows branch is
  written from documented Win32 console API behavior but is **unverified on
  real Windows hardware** - same caveat this project already applies to every
  other Windows-specific branch (see `../CLAUDE.md`).
- **A real bug found and fixed via an actual pty-driven test, not just visual
  inspection**: the first version of `tui_input.cpp`'s POSIX path mixed
  buffered `std::getchar()` with a raw `select()` call on the same file
  descriptor to distinguish a real arrow-key escape sequence from a bare
  Escape keypress. This is unsafe - a single `getchar()` call can trigger a
  `read()` syscall that slurps every currently-available byte (the *entire*
  3-byte arrow-key sequence) into stdio's own internal buffer at once,
  leaving nothing at the kernel level for the following `select()` to see -
  so `select()` wrongly reported "nothing more is coming" and every arrow key
  got misread as a bare Escape (confirmed with a Python `pty`-driven
  reproduction: simulated real `\x1b[B` byte sequences down a pseudo-terminal
  and watched the menu return "cancelled" instead of navigating). Fixed by
  switching to raw `read(STDIN_FILENO, ...)` throughout, removing the stdio
  buffering layer entirely. Re-verified with the same pty harness across 5
  scenarios (down/down/enter, down/up/enter, bare enter, bare escape,
  up-wraps-to-last-item/enter) - all now correct.
- **New `cli/src/tui_menu.{hpp,cpp}`** (`selectFromMenu()`) - the actual
  navigable menu, built on `tui_input.hpp` and the same redraw-in-place ANSI
  technique `build_status_view.cpp`/`pull_progress.cpp` already use.
- **New `ebl::color::stdinIsTty()`** alongside the existing `enabled()`
  (stdout) - `--tui` needs both checked independently, since a menu can't
  function with either end piped/redirected even if the other one is fine.

**Files modified:** `cli/src/tui_input.hpp` (new), `cli/src/tui_input.cpp`
(new), `cli/src/tui_menu.hpp` (new), `cli/src/tui_menu.cpp` (new),
`cli/src/color.hpp`, `cli/src/commands/build.cpp`,
`cli/src/commands/completion.cpp`, `cli/CMakeLists.txt`, `README.md`,
`../CLAUDE.md`, `orchestrator/package.json`, `expo-builder-gui/package.json`,
`windows/installer/ebl.iss`, `packaging/arch/PKGBUILD`,
`packaging/arch/.SRCINFO`

## v0.24.1 - CI fixed (unrelated flaky apt mirror), --status memory now shows GB

**Date:** 2026-09-09
**Type:** Fix

- **CI was failing on both `ci.yml`'s `linux-cli-build` job and
  `release.yml`'s "Assemble APT repository tree" step** - `sudo apt-get
  update` was failing outright (`E: Failed to fetch
  https://dl.google.com/linux/chrome-stable/... Hash Sum mismatch`), even
  though neither step installs anything Chrome-related. Root cause: GitHub's
  `ubuntu-latest` runner image pre-registers a `google-chrome.list` apt
  source (for whoever's workflow needs headless Chrome), and Google's own
  mirror had a transient hash-sum mismatch - `apt-get update` fails on *any*
  configured source erroring, not just the ones a given `apt-get install`
  actually needs. Not caused by anything in this repo, and not something a
  retry reliably fixes either (the mirror could stay broken for a while).
  Fixed by removing that one unused source list (`sudo rm -f
  /etc/apt/sources.list.d/google-chrome.list`) before `apt-get update` in
  both places - `release.yml`'s other `apt-get update` (inside the
  `ubuntu:24.04` container that builds the `.deb`) doesn't need this, since a
  fresh container image never has that file to begin with.
- **`ebl build --status`'s memory line now auto-scales to GB** above 1024MB
  (`state.memUsedMb`/`memLimitMb` each independently, so e.g. `512MB /
  8.00GB` is shown rather than forcing both to the same unit) - a build
  container's memory limit is routinely several GB, and `4096MB` read worse
  than `4.00GB`. Same MB→GB threshold `build.cpp`'s own `formatBytes()`
  already uses for KB→MB.

**Files modified:** `.github/workflows/ci.yml`, `.github/workflows/release.yml`,
`cli/src/build_status_view.cpp`, `orchestrator/package.json`,
`expo-builder-gui/package.json`, `cli/CMakeLists.txt`,
`windows/installer/ebl.iss`, `packaging/arch/PKGBUILD`,
`packaging/arch/.SRCINFO`

## v0.24.0 - `ebl build --status`: a live TUI dashboard during the build

**Date:** 2026-09-09
**Type:** Feature

- **New `--status` flag on `ebl build`** - replaces the raw streamed build log
  with a live, redrawing-in-place dashboard: current phase + a progress bar,
  elapsed time, the build container's CPU/memory usage (current value plus a
  short auto-scaling ASCII sparkline of recent history), and a short tail of
  recent log lines. Polls the container's stats once a second. Needs a real
  terminal - falls back to the normal streamed log (with a stderr warning) if
  stdout isn't one, and can't be combined with `--json` (both need exclusive
  control of stdout, rejected with a clear error). On failure, the buffered
  log lines are printed afterward anyway so nothing is lost for debugging,
  even though the raw log wasn't shown live.
- **New `DockerClient::getContainerStats()`** - a one-shot (not streaming)
  `GET /containers/{id}/stats?stream=false`, meant to be polled rather than
  held open. The actual frame parsing (CPU%/memory formula - same one the
  `docker` CLI itself uses) lives in new, dependency-free `docker_stats.*`
  (ported from `orchestrator/src/docker/stats.ts`'s `parseDockerStats`, kept
  in sync by hand same as `detect.cpp`/`metrics.cpp`), split out specifically
  so it's unit-testable without a real Docker daemon - 6 new test cases
  (realistic frame, `online_cpus` missing → falls back to `percpu_usage`
  array length, cgroup v1 `cache` vs. v2 `inactive_file`, non-positive CPU
  delta doesn't produce garbage, malformed/non-object input).
- **New `build_status_view.*`** (`BuildStatusView`) - the actual dashboard
  renderer, redrawing via ANSI cursor movement (the same technique
  `pull_progress.cpp` already used for one line, extended here to a whole
  block: move up N lines, clear to end of screen, repaint). Deliberately
  **plain ASCII sparklines**, not Unicode block characters - renders
  correctly on a legacy Windows console codepage without needing a global
  UTF-8 console-output change.
- **`@@PHASE:`/`@@PROGRESS:` are now actually parsed by the CLI** (previously
  only `@@ENGINE:`/`@@ARTIFACT:`/`@@ERROR:`/`@@BUILD_NUMBER:` were, despite
  `../CLAUDE.md` already documenting `build.cpp` as one of three independent
  marker consumers) - they drive `--status`'s dashboard. Note: default
  (non-`--status`) output still echoes every marker line as literal text in
  the raw streamed log - a separate, pre-existing cosmetic wart, deliberately
  left alone here to avoid any behavior change to already-shipped default
  output while adding this feature.
- **Verified beyond unit tests**: the redraw-in-place logic was smoke-tested
  standalone with fabricated changing state across 15 ticks (confirmed
  correct cursor-up counts tracking frame growth, clean final frame);
  `getContainerStats()` was verified against a real running container on a
  real Docker daemon (not just mocked JSON) - a tight busy-loop container
  correctly reported ~100% CPU.

**Files modified:** `cli/src/docker_stats.hpp` (new),
`cli/src/docker_stats.cpp` (new), `cli/src/build_status_view.hpp` (new),
`cli/src/build_status_view.cpp` (new), `cli/tests/test_docker_stats.cpp`
(new), `cli/src/docker_client.hpp`, `cli/src/docker_client.cpp`,
`cli/src/commands/build.cpp`, `cli/src/commands/completion.cpp`,
`cli/CMakeLists.txt`, `cli/tests/CMakeLists.txt`, `README.md`, `../CLAUDE.md`,
`orchestrator/package.json`, `expo-builder-gui/package.json`,
`windows/installer/ebl.iss`, `packaging/arch/PKGBUILD`,
`packaging/arch/.SRCINFO`

## v0.23.0 - `ebl --version` now checks for a newer release

**Date:** 2026-09-09
**Type:** Feature

- **`ebl -v`/`--version` now checks GitHub's releases API for a newer `ebl`**
  and prints a short notice below the usual version/build/host block if one
  exists - `A newer ebl is available: v0.23.1 (you have 0.23.0)` plus the
  releases URL. Rate-limited to at most one real network check per 24h via a
  small cache (`configDir()/update-check.json`, e.g.
  `~/.config/ebl/update-check.json`) - a fresh cache is reused with zero
  network activity; `--version` is exactly the moment a user is already
  asking about versions, so a short (2.5s timeout), best-effort check there
  is expected, not a surprise background call on every other command. Never
  a hard dependency - any failure (offline, GitHub unreachable, rate limited,
  malformed response) is silently treated as "nothing to report," and a
  failed check still advances the rate-limit window so an extended offline
  stretch or a GitHub outage doesn't mean every single invocation keeps
  retrying and eating the timeout.
- **New `cli/src/update_check.{hpp,cpp}`** (the network/caching logic) and
  **`cli/src/version_compare.{hpp,cpp}`** (just the dotted-integer version
  comparison - `"0.10.0"` must sort newer than `"0.9.0"`, which a raw string
  compare gets backwards - split into its own dependency-free module
  specifically so `cli/tests/` can unit-test it without pulling in
  `update_check.cpp`'s curl/`config_store.cpp` (and therefore OpenSSL) chain,
  preserving this test suite's existing "pure logic only" property). 6 new
  test cases in `cli/tests/test_version_compare.cpp` (renamed from
  `test_update_check.cpp` to match), verified `ebl_tests` still links with
  zero curl/OpenSSL/crypto symbols (`ldd` checked directly).
- Verified the real network path against the actual GitHub API (not just
  mocked), confirmed the 24h cache genuinely skips the network on a second
  call (0.37s → 0.006s), and confirmed the "newer version" notice itself
  renders correctly via a forged cache entry.

**Files modified:** `cli/src/update_check.hpp` (new),
`cli/src/update_check.cpp` (new), `cli/src/version_compare.hpp` (new),
`cli/src/version_compare.cpp` (new),
`cli/tests/test_version_compare.cpp` (new, renamed from
`test_update_check.cpp`), `cli/tests/CMakeLists.txt`, `cli/src/main.cpp`,
`cli/CMakeLists.txt`, `../CLAUDE.md`, `orchestrator/package.json`,
`expo-builder-gui/package.json`, `windows/installer/ebl.iss`,
`packaging/arch/PKGBUILD`, `packaging/arch/.SRCINFO`

## v0.22.0 - `ebl build --json` for scripting/CI

**Date:** 2026-09-09
**Type:** Feature

- **New `--json` flag on `ebl build`** - prints the final result as a single
  JSON object on stdout instead of the colored human summary, so `ebl build`
  can be scripted without screen-scraping ANSI text. On success:
  `artifactPath`, `sizeBytes`, `versionName`, `versionCode`, `applicationId`,
  `engine`, `buildNumber`, `durationSeconds`, `gitCommit`, `gitBranch`,
  `sha256` - the same fields the colored summary already showed, just
  structured. On failure (including a caught exception, or SIGINT/SIGTERM
  cancellation): `{"success":false,"error":"..."}` /
  `{"success":false,"cancelled":true,"durationSeconds":N}`. The exit code is
  unchanged either way (0/1/130) so a script can check either the JSON or `$?`.
- **Everything else moves to stderr in `--json` mode** - the live build log
  (raw container stdout, streamed via the existing `onChunk` callback),
  status lines ("Checking for updates...", "Container: ...", "Press Ctrl-C to
  cancel..."), and `PullProgressRenderer`'s pull-progress display (which
  previously always wrote straight to `std::cout` - it now takes an
  `std::ostream&`, defaulting to `std::cout` for its three other unaffected
  callers in `setup.cpp`/`start.cpp`/`update.cpp`) all get redirected to a
  local `log` reference that's `std::cerr` in `--json` mode, `std::cout`
  otherwise - so stdout in `--json` mode carries *only* the one final JSON
  line, verified by actually redirecting stderr to `/dev/null` and piping
  stdout straight into `python3 -m json.tool`/`json.load`.
- **`--json` never prompts for a missing Expo token** - `prompt.cpp`'s
  question text always writes to `std::cout` regardless of the caller's own
  `log` redirection, which would otherwise land in the middle of the JSON
  line. Fails fast instead with an actionable error
  (`No Expo token found... pass --expo-token or set EXPO_TOKEN`) - verified
  this doesn't hang even with stdin closed (`</dev/null`).
- Every early-validation failure (`Not a directory`, `doesn't look like an
  Expo project`, bad `--artifact`/`--engine`, missing/not-found keystore) now
  also respects `--json` via a small `fail()` helper - argument-parsing
  errors themselves (`parseArgs`, e.g. `Unknown option`) are deliberately
  exempted, same as most CLI tools with a `--json` flag: a malformed
  invocation isn't a case where `--json` can be trusted to have parsed
  correctly yet.
- Updated the four shell-completion scripts (v0.21.0) to include the new
  flag.

**Files modified:** `cli/src/commands/build.cpp`, `cli/src/pull_progress.hpp`,
`cli/src/pull_progress.cpp`, `cli/src/commands/completion.cpp`, `README.md`,
`orchestrator/package.json`, `expo-builder-gui/package.json`,
`cli/CMakeLists.txt`, `windows/installer/ebl.iss`, `packaging/arch/PKGBUILD`,
`packaging/arch/.SRCINFO`

## v0.21.0 - Shell completions: `ebl completion <bash|zsh|fish|powershell>`

**Date:** 2026-09-09
**Type:** Feature

- **New `ebl completion <shell>` subcommand** - prints a completion script to
  stdout for `bash`, `zsh`, `fish`, or `powershell`, meant to be sourced/
  redirected directly (`source <(ebl completion bash)`, etc. - see README's
  new "Shell completions" section and `ebl completion -h` for the exact
  one-liner per shell). Completes: the 8 top-level subcommands plus global
  flags; each subcommand's own flags; and the small enum-valued ones
  (`--artifact`: `apk`/`aab`, `--engine`: `auto`/`gradle`/`eas`) with their
  actual valid values instead of just the flag name. `ebl build`'s positional
  project-path argument gets real directory completion (bash: `compgen -d`;
  zsh: `_files -/`; fish: default file completion; PowerShell: not attempted,
  its native-command completer has no easy directory-completion hook).
- **New `cli/src/commands/completion.{hpp,cpp}`** - all four scripts are
  hand-written raw string literals (not generated from a shared machine-
  readable flag table, since one doesn't exist yet) against each
  subcommand's actual `printUsage()` flags - keep them in sync by hand if a
  subcommand's flags ever change, same caveat as the existing "update all
  three build-marker consumers" note in `../CLAUDE.md`.
- **Actually verified, not just written and hoped**: the bash script was
  functionally exercised (sourced, `_ebl_completions` called directly with
  mocked `COMP_WORDS`/`COMP_CWORD`, confirmed correct `COMPREPLY` for several
  cases including directory completion and enum-value completion); the zsh
  and fish scripts were syntax-checked for real (`zsh -n`, `fish -n`) inside
  a throwaway Alpine container, since neither shell is installed on the
  machine this was written on.

**Files modified:** `cli/src/commands/completion.hpp` (new),
`cli/src/commands/completion.cpp` (new), `cli/src/main.cpp`,
`cli/CMakeLists.txt`, `README.md`, `ebl_landing_page/app/docs/page.tsx`,
`../CLAUDE.md`, `orchestrator/package.json`, `expo-builder-gui/package.json`,
`windows/installer/ebl.iss`, `packaging/arch/PKGBUILD`,
`packaging/arch/.SRCINFO`

## v0.20.0 - The CLI finally has a test suite, and CI actually builds it on Linux

**Date:** 2026-09-09
**Type:** Feature

- **`.github/workflows/ci.yml` previously never built the CLI on Linux at all** -
  only the GUI (`npm run build`) and a *Windows* CLI build. A broken Linux
  build (the platform the CLI actually ships a `.deb` for) would only surface
  at release time. New `linux-cli-build` job: installs `cmake`/`libcurl4-
  openssl-dev`/`libssl-dev`, configures+builds `cli/` natively (GCC, system
  libcurl/OpenSSL - no vcpkg needed here), and runs the new test suite via
  `ctest`.
- **New `cli/tests/`: a real, if small, unit test suite** - `EBL_BUILD_TESTS`
  CMake option (`OFF` by default, so a normal build/install/release stays
  exactly as fast as before) builds `ebl_tests`, covering `json.cpp` (parsing,
  malformed input, escaping, round-tripping) and `detect.cpp` (Expo-project
  detection: valid/missing/malformed `package.json`, `dependencies` vs.
  `devDependencies`, owner/profile extraction from `app.json`/`eas.json`) -
  the two pure-logic units with no Docker/filesystem-beyond-temp-dirs/network
  dependency, so they're actually fast and deterministic to test. Uses a
  small hand-rolled harness (`tests/test_framework.hpp` - `EBL_TEST`/
  `EBL_CHECK`/`EBL_CHECK_EQ`) rather than a vendored framework like Catch2/
  doctest, consistent with this project's existing "no vendored dependencies"
  stance (`json.*` itself is hand-written for the same reason).
- **Also wired into `windows-cli-build`** - the same tests build and run
  under MSVC too (`ctest -C Release`), since neither test file touches
  anything platform-specific.

**Files modified:** `cli/tests/test_framework.hpp` (new),
`cli/tests/test_main.cpp` (new), `cli/tests/test_json.cpp` (new),
`cli/tests/test_detect.cpp` (new), `cli/tests/CMakeLists.txt` (new),
`cli/CMakeLists.txt`, `.github/workflows/ci.yml`, `../CLAUDE.md`,
`orchestrator/package.json`, `expo-builder-gui/package.json`,
`windows/installer/ebl.iss`, `packaging/arch/PKGBUILD`,
`packaging/arch/.SRCINFO`

## v0.19.3 - ebl.exe (and the installer, and the landing page) now share one real icon

**Date:** 2026-09-09
**Type:** Enhancement

- **`ebl.exe` now embeds a real app icon** instead of the linker's bare default
  - new `cli/resources/ebl.rc` (Windows-only, added to `EBL_PLATFORM_SOURCES`
    in `cli/CMakeLists.txt` - CMake's MSVC generator invokes `rc.exe`
    automatically for a `.rc` source, no extra config needed) embeds
    `cli/resources/ebl.ico`, a proper multi-resolution icon (16/32/48/64/128/256,
    PNG-compressed frames) generated from `docs/assets/ebl_logo.png` (the
    project's own container-cube mark) - square-cropped to its tight bounding
    box with a small margin, centered on a transparent canvas, via Pillow's
    `Image.save(..., sizes=[...])`.
  - `windows/installer/ebl.iss` gets a matching `SetupIconFile` pointing at the
    same `.ico`, so `ebl-setup-*.exe` itself isn't just Inno Setup's generic
    default icon before it's even run. Its existing
    `UninstallDisplayIcon={app}\bin\ebl.exe` (Add/Remove Programs entry) now
    automatically picks up the real icon too, for free, once `ebl.exe` embeds
    one.
- **Also fixed the landing page's own favicon while at it** (same
  `docs/assets/ebl_logo.png` source, regenerated the same way) -
  `ebl_landing_page/app/favicon.ico` was a different, separately-generated
  file; both now come from the one canonical logo asset instead of two
  independently-maintained copies that could silently drift apart. Verified
  with a full `npm run build` afterward.

**Files modified:** `cli/resources/ebl.ico` (new), `cli/resources/ebl.rc` (new),
`cli/CMakeLists.txt`, `windows/installer/ebl.iss`,
`ebl_landing_page/app/favicon.ico`, `../CLAUDE.md`, `orchestrator/package.json`,
`expo-builder-gui/package.json`, `packaging/arch/PKGBUILD`,
`packaging/arch/.SRCINFO`

## v0.19.2 - Patched a high-severity js-yaml CVE in the landing page's dev deps

**Date:** 2026-09-09
**Type:** Security

- **`js-yaml` 4.0.0-4.3.1 (a transitive dev dependency, pulled in via
  `eslint` -> `@eslint/eslintrc`) had a high-severity CPU-exhaustion advisory**
  ([GHSA-2883-xcg3-v3hh](https://github.com/advisories/GHSA-2883-xcg3-v3hh):
  `maxTotalMergeKeys` doesn't limit CPU use for empty merge sources) - resolved
  via `npm audit fix` (non-force; a compatible patch bump to `4.3.2` within
  `@eslint/eslintrc`'s own existing range, nothing in `package.json` itself
  changed). `npm audit` reports 0 vulnerabilities after. Verified with a full
  `npm run build` (Turbopack, all 5 routes) afterward.

**Files modified:** `ebl_landing_page/package-lock.json`,
`orchestrator/package.json`, `expo-builder-gui/package.json`,
`cli/CMakeLists.txt`, `windows/installer/ebl.iss`, `packaging/arch/PKGBUILD`,
`packaging/arch/.SRCINFO`

## v0.19.1 - Patched a critical Next.js RCE + a high-severity sharp CVE in the GUI

**Date:** 2026-09-09
**Type:** Security

- **`next` 16.3.0 had two critical/RCE-class advisories**
  ([GHSA-p293-qw3h-jr36](https://github.com/advisories/GHSA-p293-qw3h-jr36):
  unauthenticated RCE on Windows-hosted servers;
  [GHSA-2xp9-vwfh-vxw4](https://github.com/advisories/GHSA-2xp9-vwfh-vxw4):
  unauthenticated RCE in the Image Optimization API when AVIF files are used) -
  bumped to `16.3.4`, the exact patched version `npm audit` recommended, rather
  than a caret range, matching this file's existing pin style.
- **`sharp` (next's own optional dependency for image optimization) had a
  high-severity libheif vulnerability** below `0.35.4`
  ([GHSA-rgj7-g3m4-5g8c](https://github.com/advisories/GHSA-rgj7-g3m4-5g8c)) -
  resolved automatically as a side effect of the `next` bump (16.3.4 depends on
  `sharp@0.35.4`), no separate override needed.
- `npm audit` reports 0 vulnerabilities after these two changes.  Verified with
  a full `npm run build` (Turbopack, all 5 routes) afterward.

**Files modified:** `expo-builder-gui/package.json`,
`expo-builder-gui/package-lock.json`, `orchestrator/package.json`,
`cli/CMakeLists.txt`, `windows/installer/ebl.iss`, `packaging/arch/PKGBUILD`,
`packaging/arch/.SRCINFO`

## v0.19.0 - `ebl --version` now shows build/host info, not just a bare number

**Date:** 2026-09-09
**Type:** Feature

- **`ebl -v`/`--version` now prints a short description, build metadata, and
  host info**, not just `ebl <version>`:
  ```
  ebl 0.19.0 - build managed Expo (SDK 56+) projects into signed Android APK/AABs, in a disposable Docker container

  Built:    Sep  9 2026 17:23:00 (GCC 13.3.0)
  Platform: Linux x86_64
  Host:     Ubuntu 24.04.4 LTS (kernel 7.0.0-31-generic)
  ```
  `Built`/`Platform` are compile-time (`__DATE__`/`__TIME__`, compiler
  identification via `__clang_version__`/`_MSC_VER`/`__VERSION__`, architecture
  via the usual `__x86_64__`/`_M_X64`-style macros). `Host` is a new
  `ebl::hostOsVersion()` (new `src/host_info.{hpp,cpp}`, compiled on every
  platform via internal `#ifdef _WIN32` - not split into `_win`/`_unix` files,
  same pattern as `metrics.cpp`) - a **runtime** read of the actual OS this
  binary is running on right now, distinct from `Platform`: on Windows, reads
  `ProductName`/`DisplayVersion`/`CurrentBuildNumber`/`UBR` straight out of
  `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion` (the standard workaround
  for `GetVersionEx()`/`VerifyVersionInfo()` lying to any process without an
  explicit Windows 10/11 manifest entry); on Linux, `/etc/os-release`'s
  `PRETTY_NAME` plus `uname()`'s kernel release; on macOS (no `/etc/os-release`),
  falls back to plain `uname()` output.

**Files modified:** `cli/src/host_info.{hpp,cpp}` (new), `cli/src/main.cpp`,
`cli/CMakeLists.txt`, `../CLAUDE.md`, `orchestrator/package.json`,
`expo-builder-gui/package.json`, `windows/installer/ebl.iss`,
`packaging/arch/PKGBUILD`, `packaging/arch/.SRCINFO`

## v0.18.0 - install.ps1 offers to install Docker Desktop for you

**Date:** 2026-09-09
**Type:** Enhancement

- **`install.ps1` now offers to download and launch the official Docker
  Desktop installer** when it isn't found, instead of only printing a link
  and exiting. This is deliberately not a silent/scripted install - Docker
  Desktop needs admin rights and has its own license terms (free for
  personal/small business/education use, paid for larger orgs), so this
  script downloads the real installer from `desktop.docker.com` and hands
  control to its own GUI (`Start-Process -Wait`) rather than driving it with
  install flags. Declining, or the download/launch failing, falls back to the
  previous behavior (print the manual-install link, exit 1). New
  `-SkipDockerInstallPrompt` flag skips straight to that fallback message
  without prompting, for anyone who wants the old exactly-this-and-nothing-more
  behavior.
- **Also fixed a real bug that predates the native-engine detour and was
  never actually shipped fixed:** the GUI installer's `[Run]` step calls
  `install.ps1 -LocalInstallDir "{app}"`, and `$LocalInstallDir` is always
  identical to `$InstallDir` in that path - `Copy-Item -Path
  "$LocalInstallDir\bin" -Destination $InstallDir` was therefore copying a
  folder onto its own location, which throws under `$ErrorActionPreference =
  "Stop"` and silently killed the script before the PATH update ever ran,
  while Inno Setup's wizard still reported "Installed successfully" (Exec()
  wasn't used to check the exit code at the time this was written). Fixed by
  comparing the two paths first and skipping the copy entirely when they
  match - the GUI installer's own `[Files]` section already put everything
  there.

**Files modified:** `windows/install.ps1`, `windows/installer/ebl.iss`,
`README.md`, `orchestrator/package.json`, `expo-builder-gui/package.json`,
`cli/CMakeLists.txt`, `packaging/arch/PKGBUILD`, `packaging/arch/.SRCINFO`

## v0.16.0 - GitHub Releases now get real release notes, not just a changelog link

**Date:** 2026-09-09
**Type:** Feature

- **Release notes are now generated from `docs/CHANGELOG.md`, not
  `--generate-notes`.** Every tagged release previously got GitHub's
  auto-generated notes - a commit/PR list with no explanation of *why*
  anything changed - leaving the actual explanation only reachable via a link
  to the changelog. `release.yml`'s "Create GitHub Release" step now extracts
  that tag's own `## v<version> - ...` section straight out of
  `docs/CHANGELOG.md` (via `awk`, stopping at the next `## ` heading) and uses
  it as the release body directly (`--notes-file`, not `--generate-notes`),
  falling back to `gh api .../releases/generate-notes` only if a tag somehow
  has no matching section. A "Full Changelog" compare link against the
  previous tag (the one genuinely useful thing `--generate-notes` provided) is
  still appended by hand, computed from `git tag --sort=-v:refname`. Requires
  `actions/checkout`'s `fetch-depth: 0` (was the default shallow clone) so the
  full tag history is actually available to sort.

**Files modified:** `.github/workflows/release.yml`, `orchestrator/package.json`,
`expo-builder-gui/package.json`, `cli/CMakeLists.txt`, `windows/installer/ebl.iss`,
`packaging/arch/PKGBUILD`, `packaging/arch/.SRCINFO`

## v0.15.1 - Tried a native (non-Docker) Windows build engine - abandoned

**Date:** 2026-09-09
**Type:** Refactor

- **Tried, and scrapped: a native Windows build engine.** To avoid Docker
  Desktop/WSL2 friction on Windows (licensing, install size, WSL2 memory
  tuning, the Engine API crashing under memory pressure during a heavy native
  compile), we built a second build engine that installed the Android SDK/
  JDK/Node directly on the Windows host and ran builds as real host processes
  - no container at all. This included a full Win32 toolchain provisioner
  (JDK/Android SDK/Node detection+download), a Job-Object-based process
  runner with wall-clock and idle-CPU timeouts, a native reimplementation of
  `build-entrypoint.sh`'s phases, an installer wizard page to choose Native vs
  Docker, and a checkbox-based uninstaller for the native toolchain.
- **Why it was abandoned:** real Windows hardware testing (after several
  rounds of fixing genuine bugs - a `.bat`-launch limitation in
  `CreateProcess`, an unanswerable license prompt caused by `System.console()`
  bypassing piped stdin, a directory-rename collision, console codepage
  mojibake, a stale cached Node version) surfaced a fundamental, unfixable
  blocker: `eas build --local` refuses to run on any platform except macOS or
  Linux, even when building for Android - a hard-coded eas-cli restriction,
  not something native mode was in a position to work around. Since `eas
  build --local` is one of this tool's two build engines (the other being
  direct Gradle), a Windows-native engine that can never support one of them
  isn't the reliable, friction-free alternative to Docker it was meant to be.
- **Decision:** revert entirely rather than ship a build engine with a known,
  unfixable gap. Effort on Windows now goes into improving the existing
  Docker + WSL2 path instead (the `install.ps1`/`uninstall.ps1`/`ebl.iss`
  packaging and the WSL2 memory/swap auto-tuning already in place here, from
  v0.13.0-v0.15.0, are unaffected and remain the one supported Windows path).
  No code changes in this entry beyond this changelog note - the native-engine
  commits were reverted rather than patched, so there is nothing left in the
  tree describing what to keep in sync going forward.

## v0.15.0 - `ebl update`, and a fix for eas-cli getting stuck stale

**Date:** 2026-09-08
**Type:** Feature / Fix

- Added `ebl update`: force-refreshes the runner/orchestrator/web images right
  now, unconditionally. `ebl build`/`ebl start` already pull on every run
  (`ensureRunnerImage`/`ensureServiceImage`), but a plain pull only transfers
  layers that changed upstream — it can't fix an image whose *published* tag was
  itself built from a stale Docker layer cache. For the runner image
  specifically, if pulling isn't possible at all (offline, or a custom
  `--runner-image` that was never published), `ebl update` rebuilds it from the
  bundled context with Docker's build cache fully disabled (`nocache=1&pull=1`,
  not a normal cached build) — `DockerClient::buildImage` gained a `noCache`
  parameter for this; every other caller still leaves it `false`.
- Root cause investigated: `docker/runner/Dockerfile`'s `npm install -g
  npm@latest eas-cli@latest` layer only ever re-resolves "latest" the first time
  it's actually built — every build after that (local *or* CI) silently reuses
  whatever was "latest" back then, since Docker's cache key for that instruction
  doesn't depend on wall-clock time. `.github/workflows/docker-publish.yml`
  compounds this by caching across separate CI runs (`cache-from`/`cache-to:
  type=gha`), so a release with no earlier-layer changes could in principle
  silently republish the exact same stale eas-cli forever. (The specific
  staleness that prompted this — a locally pulled runner image showing
  `eas-cli/21.8.0` against a then-current `23.2.0` on npm — turned out to
  actually be a 3-week-old local pull on one machine, not a stale Hub image; a
  fresh pull already returned `23.2.0`. The CI risk above is still real and
  worth closing pre-emptively, so it's fixed regardless.)
- Fixed via a new `EAS_CLI_CACHE_BUST` build arg on that Dockerfile layer
  (`RUN echo "cache-bust: ${EAS_CLI_CACHE_BUST}" && npm install ...` — the value
  has to actually appear in the instruction for Docker to key its cache on it).
  `docker-publish.yml` and `scripts/publish-images.sh` (the manual publish path)
  both now pass a fresh value on every run; local dev builds
  (`Makefile`/`docker-compose.yml`) deliberately don't, so they keep normal
  layer-cache reuse for fast iteration. Verified the cache-invalidation mechanism
  itself against a minimal standalone Dockerfile (same ARG pattern): identical
  arg value → cached; changed value → rebuilds.
- Verified `ebl update` end-to-end against real Docker: the pull-success path
  (all three images), and the pull-failure → local no-cache rebuild fallback
  (confirmed a real base-image re-pull via Docker's build log, not a cached
  `FROM` layer) — cancelled once the mechanism was confirmed, since a full
  from-scratch runner build takes ~10-20 minutes and wasn't otherwise needed.

**Files modified:** `cli/src/commands/update.{hpp,cpp}` (new),
`cli/src/docker_client.{hpp,cpp}`, `cli/src/main.cpp`, `cli/CMakeLists.txt`,
`docker/runner/Dockerfile`, `.github/workflows/docker-publish.yml`,
`scripts/publish-images.sh`, `README.md`,
`ebl_landing_page/app/docs/page.tsx`, `../CLAUDE.md`,
`orchestrator/package.json`, `expo-builder-gui/package.json`,
`windows/installer/ebl.iss`, `packaging/arch/PKGBUILD`, `packaging/arch/.SRCINFO`

## v0.14.1 — Patch vulnerable eslint/build-tooling transitive deps in the GUI

**Date:** 2026-09-08
**Type:** Fix

- `npm audit` flagged 3 high-severity issues in `expo-builder-gui`, all transitive
  devDependencies of `eslint`/`eslint-config-next` (lint/build tooling only — never
  bundled into the built GUI image): `brace-expansion` (DoS via unbounded
  expansion/intermediate arrays), `browserslist` (unbounded memory growth; a crash/
  prototype-write via untrusted custom stats), `js-yaml` (quadratic CPU consumption
  resolving `!!omap`). Fixed via plain `npm audit fix` — patched in place without
  touching `eslint-config-next`'s own pinned version, so none of its lint rules
  changed. `npm audit` now reports 0 vulnerabilities; `npm run lint` and `npm run
  build` both still pass (a handful of pre-existing, unrelated lint findings —
  `no-explicit-any`, two stale `eslint-disable` comments — were left alone, out of
  scope for this fix).
- Bumped per `../CLAUDE.md`'s version-management rule (any change to
  `expo-builder-gui`, however small, moves the shared orchestrator+GUI+CLI version):
  `pkgver` in `packaging/arch/PKGBUILD` reset to `0.14.1`/`pkgrel=1` and its
  `sha256sums` reset to `SKIP` until `v0.14.1` is actually tagged/released (see
  `docs/RELEASING.md`).

**Files modified:** `expo-builder-gui/package-lock.json` (dependency fix; its
`package.json` itself didn't need to change), `orchestrator/package.json`,
`expo-builder-gui/package.json` (version bump only), `cli/CMakeLists.txt`,
`windows/installer/ebl.iss`, `packaging/arch/PKGBUILD`, `packaging/arch/.SRCINFO`

## Arch packaging follow-up (PKGBUILD pkgrel 1 → 2, no ebl version change)

**Date:** 2026-09-08
**Type:** Fix / Enhancement

- `packaging/arch/PKGBUILD`'s `sha256sums` was `SKIP` at v0.14.0 release time; now
  pinned to the real, verified checksum of the tagged `v0.14.0` source archive.
  Verified against the live GitHub release in a fresh `archlinux:latest` container:
  `makepkg -s` reports the checksum as `Passed` (not `Skipped`), and the full
  build/install/`ebl --version`/uninstall cycle still works end-to-end. Regenerated
  `packaging/arch/.SRCINFO` to match.
- Per `../CLAUDE.md`'s PKGBUILD-only bump rule, this bumped `pkgrel` (1 → 2), not
  the shared `pkgver`/orchestrator/GUI/CLI/Windows version — the underlying CLI
  build is unchanged, only the packaging metadata was fixed.
- Documented the Arch install path on the landing page
  (`ebl_landing_page/app/download/page.tsx`: a dedicated "One-line installer (any
  distro)" step covering the `pacman`-detection path, a "built by hand" step for
  the PKGBUILD directly, and a `pacman -R ebl` uninstall step; `app/docs/page.tsx`'s
  quick-start now points Arch users at the Download page instead of only showing
  the Debian/Ubuntu APT block) and expanded `docs/RELEASING.md`'s Arch section with
  the exact checksum-refresh command for future releases.
- AUR submission itself remains on hold — no AUR account/SSH key for this project
  yet; see `docs/RELEASING.md`.

**Files modified:** `packaging/arch/PKGBUILD`, `packaging/arch/.SRCINFO`,
`docs/RELEASING.md`, `ebl_landing_page/app/download/page.tsx`,
`ebl_landing_page/app/docs/page.tsx`

## v0.14.0 — Native package support for Arch-based distros

**Date:** 2026-09-08
**Type:** Feature

- Added `packaging/arch/PKGBUILD`, which builds the CLI from source (CMake) against
  the installing machine's own `curl`/`openssl` via `makepkg` — no prebuilt-binary
  ABI risk the way the Ubuntu-24.04-linked `.deb` would have on Arch, and no new CI
  publishing job needed since there's no binary artifact to sign/host. Verified
  end-to-end in an `archlinux:latest` container: `makepkg -si` builds, installs, and
  produces a fully pacman-tracked package (`pacman -Qi`/`-Ql`/`-R` all behave
  correctly).
- `install.sh` now detects `pacman` and prefers this path (falling back to the
  existing plain-tarball install when run as root — `makepkg` refuses that — or when
  `makepkg` itself is missing), inserted between the existing APT-repo and generic
  `.deb`/tarball paths without changing either of them.
- Not published to the AUR yet (`sha256sums=('SKIP')` is deliberate until then — see
  `docs/RELEASING.md`'s new "Arch Linux packaging" section for why and what a
  submission would need).
- `packaging/arch/PKGBUILD`'s `pkgver` joins the four other version fields that must
  always be bumped together (see `../CLAUDE.md#-version-management`).

**Files modified:** `install.sh`, `packaging/arch/PKGBUILD` (new),
`packaging/arch/.SRCINFO` (new), `README.md`, `docs/RELEASING.md`, `../CLAUDE.md`,
`cli/CMakeLists.txt`, `orchestrator/package.json`, `expo-builder-gui/package.json`,
`windows/installer/ebl.iss`

## v0.13.2 — Version the Inno Setup installer's filename; sync the real landing page

**Date:** 2026-08-02
**Type:** Fix

- `windows/installer/ebl.iss`'s `OutputBaseFilename` was the fixed
  `ebl-setup`, so every release's GUI installer was indistinguishable by name
  (`ebl-setup.exe`) — now `ebl-setup-{#MyAppVersion}.exe`, matching how the
  `.deb` is already versioned (`ebl_<version>_amd64.deb`). Safe to do: README/
  the landing page link to the Releases page, not a fixed `latest/download/`
  URL, so nothing depended on the name staying constant (unlike
  `ebl-windows-amd64.zip`, which `install.ps1` *does* fetch by fixed name —
  left untouched). Also added `VersionInfoVersion`/`VersionInfoProductVersion`/
  `VersionInfoDescription` so the compiled installer's own Win32 version
  resource (Explorer → Properties → Details) shows the real version too — it
  was previously unset. `.github/workflows/release.yml`'s upload step now
  resolves the built filename with `Get-ChildItem ebl-setup-*.exe` instead of
  hardcoding it, so it doesn't need editing on every version bump.
- Discovered `ebl_landing_page/` while making this change — a dedicated
  marketing site (separate from both `README.md` and
  `expo-builder-gui/app/page.tsx`, the in-app dashboard) with its own
  `/download` page duplicating install/uninstall/system-requirements content.
  This is likely what "the landing page" meant in v0.13.0/v0.13.1's requests,
  so it gets the same updates those versions made to `README.md`: the WSL2 →
  Docker Desktop → installer setup order, updated RAM/disk guidance (disk
  figure corrected from a stale "20+ GB" to "~40 GB" to account for WSL2 swap
  headroom, which the original figure predated), `ebl clean --all` mentioned
  for reclaiming space, and the "run `ebl clean --all` first" uninstall
  callout. Verified with a full `next build` (not just `tsc --noEmit`) — this
  page has no CI coverage (`ci.yml` only builds `expo-builder-gui`), so this
  was the only way to confirm the JSX actually compiles.

**Files modified:** `windows/installer/ebl.iss`, `.github/workflows/release.yml`,
`README.md`, `docs/RELEASING.md`, `ebl_landing_page/app/download/page.tsx`

## v0.13.1 — Point uninstall instructions at `ebl clean --all` first

**Date:** 2026-08-02
**Type:** Fix

- `README.md`'s Uninstall section only ever covered removing the `ebl` binary
  itself (`apt remove`/`uninstall.ps1`/Add-or-Remove-Programs) — none of those
  touch Docker, so the runner/orchestrator/web images, Gradle/npm cache
  volumes, and any leftover build containers (see `ebl clean`, v0.13.0) were
  silently left behind. Added a note at the top of the section pointing at
  `ebl clean --all` first, while `ebl`/Docker are both still around to do it
  cleanly — the alternative is hunting all of that down by hand with raw
  `docker` commands after the fact.

**Files modified:** `README.md`

## v0.13.0 — `ebl clean` command; landing page setup/requirements section

**Date:** 2026-08-02
**Type:** Feature

- New `ebl clean [--all]` subcommand (`cli/src/commands/clean.cpp`, wired into
  `main.cpp`/`CMakeLists.txt`): removes ebl's own stopped build containers
  (labeled with `kAppPathLabel`, found via `DockerClient::listBuildContainers` —
  a new `all=1` sibling of the existing `findRunningBuildContainerByAppPath`
  query). Didn't exist before — every leftover container from an interrupted or
  crashed build had to be found and removed with raw `docker` commands by hand,
  which is exactly what this session spent several rounds doing. With `--all`,
  also removes the shared `expo-builder-local_gradle-cache`/`_npm-cache` volumes
  (new `DockerClient::removeVolume`) and the runner/orchestrator/web images (new
  `DockerClient::removeImage`) — refuses if any build container is currently
  running rather than pulling a cache volume out from under it (Docker's own
  `DELETE /volumes` would just 409 on an in-use volume regardless, but this
  gives a clearer message up front).
- `windows/install.ps1`'s WSL2 step (added in v0.12.0) previously just silently
  skipped tuning if `wsl.exe` wasn't found at all — now it warns explicitly,
  with the exact `wsl --install` command and a reminder that it needs a
  restart, mirroring how the existing Docker Desktop check already behaves
  rather than leaving a WSL2-less machine with no guidance.
- `README.md` (the project's actual landing page — not `expo-builder-gui/app/
  page.tsx`, which is the in-app dashboard only ever seen *after* Docker/WSL2
  already work) gained a numbered Windows setup order: install WSL2
  (`wsl --install`, then restart) → install Docker Desktop → run the
  installer, which now checks for and prompts about both rather than assuming
  they're already present. Also states the real resource requirements this
  session found the hard way: 16GB+ RAM recommended (a multi-ABI native
  Android compile inside Docker Desktop's WSL2 VM can exhaust less, crashing
  the Engine API into `500`s rather than just slowing down — see v0.12.0), and
  ~40GB free disk (WSL2 swap headroom + the runner image + Gradle/npm caches),
  reclaimable with the new `ebl clean --all`. `ebl clean` also added to the
  Command reference table.

**Files modified:** `cli/src/commands/clean.{hpp,cpp}` (new), `cli/src/main.cpp`,
`cli/CMakeLists.txt`, `cli/src/docker_client.{hpp,cpp}`, `README.md`,
`windows/install.ps1`

## v0.12.0 — Auto-tune WSL2 memory/swap from detected host RAM on install

**Date:** 2026-08-02
**Type:** Feature

- `ebl.exe` itself never touches WSL2 (it talks to Docker Desktop's named pipe
  directly), but the *build containers* run inside Docker Desktop's WSL2 VM
  backend, and WSL2's own default cap (50% of host RAM, swap wherever the system
  drive has room) proved routinely too little for a real Android build — a cold,
  multi-ABI native compile (`react-native-worklets`/`react-native-screens` across
  arm64-v8a/armeabi-v7a/x86/x86_64) plus Gradle/Kotlin daemons exhausted it,
  which crashed Docker Desktop's backend (the Engine API started returning
  `500`s on every request, not just the build's own) rather than just slowing
  the build down. Reproduced and root-caused live on an ~15.5GB-RAM Windows
  laptop: `vmmemWSL` pinned at its ~7.75GB default cap mid-`compileReleaseKotlin`,
  `docker ps -a` itself failing with `500 Internal Server Error`.
- `windows/install.ps1` now writes/updates `%UserProfile%\.wslconfig`'s `[wsl2]`
  `memory=`/`swap=` from `Win32_ComputerSystem.TotalPhysicalMemory`: reserves the
  larger of 3GB or 25% of RAM for Windows itself, gives the rest to the VM
  (floor 4GB), and sets swap to 2x that memory figure (floor 8GB, cap 32GB) since
  swap is cheap sparse disk space rather than RAM. Verified against the real
  15.5GB machine above: formula gives memory=11GB/swap=22GB, matching the
  11GB/24GB hand-tuned config that was confirmed to fix the crash.
- If the system drive doesn't have (`swap size` + 20GB) free, the swap file is
  instead placed on whichever other fixed drive has the most free space (under
  `<drive>:\ebl-data\wsl-swap.vhdx`) — a build filling the system drive with its
  own giant swap file is exactly the kind of self-inflicted disk pressure this
  exists to prevent. Also reproduced live: the same machine's `C:` drive hit
  0.2GB free during this investigation (WSL2/Docker Desktop VHDX + build caches),
  which independently caused the same `500` failures.
- Parses any existing `.wslconfig` into an ordered section/key map before
  writing, so unrelated settings (a user's own `[experimental]` block,
  `processors=`, etc.) survive. An existing `[wsl2]` `memory=` is treated as
  deliberate (yours, or a previous ebl install's) and left alone unless
  `-ForceWslConfig` is passed; `-SkipWslConfig` opts out entirely. Wrapped in
  try/catch so a failure here (e.g. `Get-CimInstance` unavailable) warns and
  falls through to the rest of setup rather than aborting the install — this
  step is best-effort, not a hard prerequisite like the Docker Desktop check.
  Applies to both the one-line web installer and the Inno Setup GUI installer,
  since `ebl-setup.exe` just runs this same script with `-LocalInstallDir`.

**Files modified:** `windows/install.ps1`

## v0.11.5 — Fix Windows build reliability: git clone exit 128, and flat-timeout kills of healthy builds

**Date:** 2026-07-31
**Type:** Fix

- `eas build --local`'s and `gradlew`'s long native-compile phases were killed by
  a flat wall-clock cap (`EAS_BUILD_TIMEOUT`/`GRADLE_TIMEOUT`, 40 min) even while
  actively compiling — a cold, multi-ABI native build (several C++ modules like
  `react-native-worklets`/`react-native-screens` compiling for
  arm64-v8a/armeabi-v7a/x86/x86_64 with no warm Gradle cache) can legitimately run
  well past that. Replaced with `run_with_idle_timeout` (new in
  `build-entrypoint.sh`): polls cumulative CPU time across the whole descendant
  process tree and only kills once that hasn't moved for
  `EAS_BUILD_IDLE_TIMEOUT`/`GRADLE_IDLE_TIMEOUT` (default 10 min each) — a phase
  that's silently CPU-busy (a linker, a large compile unit with no stdout for
  minutes) is no longer mistaken for a stall. `EAS_BUILD_TIMEOUT`/`GRADLE_TIMEOUT`
  still apply as an outer 2h safety-net ceiling. Deliberately does not redirect
  the child's stdout/stderr to watch for output instead of CPU — this container
  gets a real TTY (`Tty:true`) specifically so `--console=rich` can render the
  live Gradle progress line `build/progress.ts` parses; piping fd 1 through
  anything (e.g. `tee`, tested and reverted) turns it into a plain FIFO from the
  child's point of view and silently breaks that detection. `kill_tree` signals
  the stalled process and its descendants individually (recursive `pgrep -P`),
  never the whole process group, since everything this script runs — including
  the monitor loop itself — shares one process group and a group-wide `SIGKILL`
  would kill the monitor mid-kill before it could report back. Added `procps` to
  the runner image so `pgrep`/`ps` are guaranteed present rather than relying on
  them being pulled in transitively by the Ubuntu base image.
- On Windows, Docker Desktop's bind-mount layer doesn't map host ownership —
  bind-mounted project files show up **root-owned** inside the runner container
  regardless of `BUILD_UID`, unlike native Linux bind mounts which preserve real
  host ownership. This tripped git's "dubious ownership" safety check the moment
  `eas build --local`'s internal `git clone --no-checkout --no-hardlinks --depth 1
  file:///work/app ...` snapshot step read the mounted app dir as a repository,
  failing the whole build with `git clone ... exited with non-zero code: 128`
  after 7-8 minutes (right after credentials/keystore resolution). Reproduced
  directly: mounting a real project repo read-only as UID 1000 against a
  root-owned tree reliably reproduces `fatal: detected dubious ownership in
  repository at '/work/app'`, exit 128.
- Root cause of why the existing `git config --global --add safe.directory
  "${APP_DIR}"` in `build-entrypoint.sh` didn't already cover this: it's scoped to
  one exact path and only takes effect if the process reading it has `$HOME` set
  to `builder`'s home — `eas-cli`'s internal git subprocess isn't guaranteed to
  inherit that environment.
- Fixed by baking `git config --system --add safe.directory '*'` into the runner
  image at build time (Dockerfile, still root at that point) instead — writes to
  `/etc/gitconfig`, which is env-independent and applies regardless of which user
  or `$HOME` any subprocess ends up using. No effect on Linux, where the ownership
  mismatch never occurs in the first place.

**Files modified:** `docker/runner/Dockerfile`, `docker/runner/build-entrypoint.sh`

## v0.11.6 — Fix two bugs in v0.11.5's idle-timeout monitor

**Date:** 2026-07-31
**Type:** Fix

- Two bugs found via a real build after v0.11.5 landed, both now fixed:
  (1) `tree_cpu_seconds`'s `HH:MM:SS` parsing did plain `$(( ))` arithmetic on
  `ps -o time=`'s zero-padded fields — bash's arithmetic evaluator treats a
  leading-zero literal as octal, and "08"/"09" aren't valid octal digits, so
  any build running past ~8 minutes of cumulative CPU time hit
  `value too great for base (error token is "08")`, silently broke CPU
  tracking for the rest of the run, and caused a false-positive stall-kill of
  an otherwise-healthy build. Fixed by forcing base-10 with the `10#` prefix on
  every component. Verified with a real ~9.5-minute CPU-busy process tree
  (crossing the 08/09 boundary repeatedly) surviving the full run without being
  killed. (2) The `|| fail "... stalled ..."` message at both call sites was
  unconditional — it claimed "stalled" even when the wrapped command exited on
  its own with a real (non-124) failure code, which is exactly what made bug
  (1)'s false-positive kill read as a plausible timeout instead of the bug it
  was. Both call sites now branch on the actual exit status and only say
  "stalled" when it's genuinely 124.

**Files modified:** `docker/runner/build-entrypoint.sh`

## v0.11.4 — Real progress bars for `docker pull`-style image pulls/updates

**Date:** 2026-07-30
**Type:** Fix

- `cli/src/pull_progress.hpp`'s `PullProgressRenderer` already redrew each layer's
  line in place (like the real `docker` CLI), but every "Downloading"/"Extracting"
  line only ever showed bare status text, no bar — because the Docker Engine API's
  raw `/images/create` stream never actually includes a pre-rendered `progress` bar
  string (confirmed by curling `/images/create` directly against dockerd: only
  `progressDetail: {current, total}` byte counts come back). The bar the real
  `docker` CLI shows is rendered client-side from those counts, not sent over the
  wire — `docker_client.cpp`'s old `event.contains("progress")` check was
  effectively dead code.
- `DockerClient::pullImage` (`cli/src/docker_client.cpp`) now synthesizes the bar
  itself from `progressDetail`: a fixed-width 30-char `[===>   ]` bar plus
  docker-style human sizes (1000-based, e.g. `2.506MB/3.418MB`, mirroring
  `docker/pkg/units.CustomSize`'s `%.4g` formatting). One change point — `setup.cpp`
  (`ebl setup`'s image pulls/updates), `build.cpp`, and `start.cpp` all get it for
  free since they only ever forward whatever `pullImage` hands them to the
  already-correct `PullProgressRenderer`.
- Verified against a real pull through a pty (`script`): each layer's line now
  animates in place, e.g. `Downloading [=====================>        ]
  2.506MB/3.418MB` growing to completion, then `Extracting [...]`, then
  `Pull complete` — matching real `docker pull` output.

**Files modified:** `cli/src/docker_client.cpp`, `cli/src/pull_progress.hpp`,
`orchestrator/package.json`, `expo-builder-gui/package.json`, `cli/CMakeLists.txt`,
`windows/installer/ebl.iss`

## v0.11.3 — Fix `eas build --local` wedging permanently inside the build container

**Date:** 2026-07-30
**Type:** Fix

- Root cause, reproduced live: the build container is created with `Tty: true`
  (`cli/src/docker_client.cpp`'s `createContainer`) so its stdout/stderr is a real
  pty, but `docker/runner/build-entrypoint.sh`'s `run_with_timeout()` wrapped every
  step in plain `timeout --kill-after=10s`. Without `--foreground`, GNU `timeout`
  puts the wrapped command in a *new* process group (so `--kill-after` can signal
  the whole subtree), and that new group never becomes the pty's foreground group —
  it stays whatever PID 1 started with. The instant the wrapped command touches the
  terminal (`eas-cli`/its spinner libs checking `isTTY` and doing an ioctl, even
  under `--non-interactive`), the kernel sends it `SIGTTIN`/`SIGTTOU` and stops it
  (confirmed via `ps -o pid,pgid,tpgid,stat`: `pgid=44`, `tpgid=1`, `STAT=Tl`) —
  permanently, since nothing ever sends `SIGCONT`. Read externally as an indefinite
  stall right after "Using Keystore from configuration", not a timeout, because a
  *stopped* process can't act on `timeout`'s eventual `SIGTERM` either — only
  `--kill-after`'s `SIGKILL` would ever have landed, 40 minutes later.
- Fix: added `--foreground` to the `timeout` invocation in `run_with_timeout()` so
  the wrapped command stays in `timeout`'s own process group, which stays in sync
  with the pty's foreground group — no more TTY-triggered stop. Affects every step
  wrapped by `run_with_timeout` (`npm ci`/`install`, `expo prebuild`,
  `eas build --local`, `gradlew assemble/bundleRelease`), not just the EAS path.
- This requires a rebuilt/re-pulled runner image to take effect (the script is
  baked into `docker/runner/Dockerfile` at image-build time, not mounted per-build).

**Files modified:** `docker/runner/build-entrypoint.sh`, `orchestrator/package.json`,
`expo-builder-gui/package.json`, `cli/CMakeLists.txt`, `windows/installer/ebl.iss`

## v0.11.2 — `ebl setup` finishes a fresh Docker install properly

**Date:** 2026-07-30
**Type:** Enhancement

- `ebl setup`'s auto-install path (`cli/src/commands/setup.cpp`) ran the official
  `get.docker.com` convenience script when Docker wasn't found, but stopped there —
  the script installs the packages, but (unlike the manual apt flow) doesn't enable
  or start the systemd service, and never adds the invoking user to the `docker`
  group. A fresh install would report success and then immediately fail the
  `docker.ping()` check right after, or leave the daemon not actually running.
- Now runs `sudo systemctl enable docker` + `sudo systemctl start docker` and
  `sudo usermod -aG docker $USER` right after a successful install script run —
  best-effort (exit codes intentionally ignored; `ebl setup` still explains the
  logout/`newgrp docker` step needed for the new group membership to take effect
  in the *current* shell, since that can't be fixed programmatically).
- Also hardened the other existing branch: when `docker` is already installed but
  the daemon isn't reachable, `ebl setup` previously just printed "try: sudo
  systemctl start docker" and exited — it now runs that (plus `enable`) itself and
  re-checks before giving up.
- Every remaining failure exit in this flow now explicitly says to re-run `ebl
  setup` once Docker is actually up (the still-unreachable-after-start-attempt
  message was the one path that didn't).

**Files modified:** `cli/src/commands/setup.cpp`

## v0.11.1 — Note: v0.11.0's runner-image fix needs a tag push to actually ship

**Date:** 2026-07-30
**Type:** Fix (process/docs)

- No code change in this entry — documenting a gap found while verifying v0.11.0
  actually reached a real build. `build-entrypoint.sh` is baked into the runner
  image at Docker build time (`docker/runner/Dockerfile`'s `COPY
  build-entrypoint.sh ...`), not bind-mounted at container start. `v0.10.0`'s
  `ebl build` autoupdate makes `ensureRunnerImage()` unconditionally pull
  `41vi4p/expo-builder-local-runner:latest` before every build. Since
  `docker-publish.yml` only rebuilds/republishes that image on a `v*` tag push,
  and the last tag actually pushed to the remote was `v0.9.1`, every `ebl build`
  — including ones run after v0.11.0's local fix landed — kept silently
  re-pulling the pre-fix image and reproducing the exact hang v0.11.0 was
  supposed to have already fixed.
- Net effect: a local source fix to `docker/runner/` is inert for any user
  until a version tag is actually pushed (triggers both `release.yml` and
  `docker-publish.yml`). Recorded here so this isn't mistaken for the v0.11.0
  fix being ineffective — it was never published, not wrong.

**Files modified:** none (diagnosis only — see `docs/RELEASING.md` for the tag-push step still owed)

## v0.11.0 — Bounded timeouts so a stalled step can't hang a build forever

**Date:** 2026-07-29
**Type:** Feature

- Root cause of a real, reproduced hang: `docker/runner/build-entrypoint.sh`'s
  install step already had a fallback (`npm ci || npm install
  --legacy-peer-deps`), but it was useless whenever `npm ci` needed to fall
  into live dependency resolution (e.g. `package-lock.json` drifted out of
  sync with `package.json`, combined with a real peer-dependency conflict) —
  instead of failing fast the way `npm install` does, `npm ci` hung
  indefinitely on both npm 12.0.1 and 11.15.0, so the `||` fallback never
  got a chance to run. A build could sit at "Installing dependencies" with
  0% CPU and 0 network activity for however long a user was willing to wait.
- Added `run_with_timeout()` — wraps a command in `timeout --kill-after=10s`
  (SIGTERM first, SIGKILL 10s later if that alone doesn't take, matching
  what we observed hung npm/gradle processes actually need to die) — and
  applied it to every step that talks to a registry, a daemon, or a native
  toolchain and could plausibly hang: `npm ci`/`npm install`, `expo
  prebuild`, `eas build --local`, and `gradlew assemble/bundleRelease`.
  Budgets are env-overridable (`INSTALL_TIMEOUT`, `INSTALL_FALLBACK_TIMEOUT`,
  `PREBUILD_TIMEOUT`, `EAS_BUILD_TIMEOUT`, `GRADLE_TIMEOUT`) for unusually
  large projects or slow links. A timeout now converts into the existing
  `npm ci` → `npm install` fallback handoff (previously dead code in
  practice), or a clear `@@ERROR:` message identifying which step and
  timeout fired, surfaced through both consumers exactly like any other
  build failure — no new marker type, so `progress.ts`/`BuildTimeline.tsx`
  needed no changes.
- Added `check_disk_space()`, run before any real work starts, checking both
  the project bind mount and `/cache` (the npm/gradle volumes, which can be
  on a different filesystem) — hard-fails fast with a clear message below
  `MIN_FREE_DISK_MB` (2GB default) rather than letting a near-full disk
  degrade into the same kind of silent stall a low-disk condition
  contributed to in practice.
- Verified the `npm ci`-hangs → fallback → succeeds path, and the
  both-fail → clean `@@ERROR` path, against a fake hanging `npm` in
  isolation — both complete in bounded time with the correct exit codes.

**Files modified:** `docker/runner/build-entrypoint.sh`

## v0.10.0 — `ebl build`/`ebl start` now check for image updates

**Date:** 2026-07-29
**Type:** Feature

- `ebl build`'s `ensureRunnerImage()` (`cli/src/commands/build.cpp`) previously
  only pulled the runner image if it was missing locally, then reused whatever
  was cached forever — a local `:latest` tag never got refreshed even after a
  newer image was published to Docker Hub. It now always attempts a pull
  first, on every build; Docker's pull is idempotent (only transfers changed
  layers, no-ops quickly when already current), so this doubles as the update
  check without materially slowing down an already-current build. Falls back
  exactly as before when offline/unreachable: uses the cached local image if
  the pull fails but one exists, otherwise builds it from the bundled
  `docker/runner/` context — still fully offline-capable after the first
  successful pull or local build.
- `ebl start`'s `ensureServiceImage()` (`cli/src/commands/start.cpp`) gets the
  same update check, but interactive rather than silent: unlike a build's
  disposable container, `ebl start` always tears down and recreates the
  orchestrator/web containers on every run (`createServiceContainer` already
  removes any same-named container first), so a freshly pulled image takes
  effect immediately — worth confirming before spending the time/bandwidth on
  every single `ebl start`. Prompts "Check for a newer `<name>` image?"
  (default yes) only when a cached image already exists; a fresh install with
  nothing cached yet still just pulls straight through, no prompt. Declining,
  or a failed check with a cached image to fall back to, both just proceed
  with what's already local.
- `ebl setup`'s image pulling (`commands/setup.cpp`) already pulled
  unconditionally on every run, so it needed no change — both of the above
  now line up with that existing behavior (`ebl build` fully, `ebl start`
  with a confirmation step given its higher blast radius).

**Files modified:** `cli/src/commands/build.cpp`, `cli/src/commands/start.cpp`

## v0.9.2 — Fix `apt update` i386 warning from the hosted APT repo

**Date:** 2026-07-29
**Type:** Fix

- The `deb` line added to `/etc/apt/sources.list.d/ebl.list` (by `install.sh`,
  and shown in the manual setup instructions in `README.md`,
  `docs/APT_REPO_SETUP_GUIDE.md`, and the landing page's docs/download pages)
  had no `arch=` restriction, so apt tried to fetch `i386` `Packages` metadata
  from it on any system with `i386` added as a foreign architecture (e.g. for
  Steam/Wine) — the repo only publishes `amd64`, so this always failed with a
  "Skipping acquire ... doesn't support architecture 'i386'" notice. Now
  scoped to `arch=amd64`.

**Files modified:** `install.sh`, `README.md`, `docs/APT_REPO_SETUP_GUIDE.md`,
`ebl_landing_page/app/docs/page.tsx`, `ebl_landing_page/app/download/page.tsx`

## v0.9.1 — Fix `eas build` hanging on a phantom "initialize git?" prompt

**Date:** 2026-07-29
**Type:** Fix

- `docker/runner/build-entrypoint.sh` now runs `git config --global --add
  safe.directory "${APP_DIR}"` before any build steps. Root cause: Docker
  Desktop's bind-mount for a host path doesn't preserve real host file
  ownership — every file shows up owned by a UID that essentially never
  matches the re-homed `builder` user the build actually runs as (observed on
  Windows/Docker Desktop: bind-mounted files show up owned by root
  regardless of `BUILD_UID`, confirmed by mounting a real repo into a plain
  container as uid 1000 and reproducing `fatal: detected dubious ownership in
  repository`). Git's post-CVE-2022-24765 ownership check then refuses to
  read the project's `.git`, and `eas build --local` doesn't surface that
  git error at all — it just falls back to an interactive "It looks like you
  haven't initialized the git repository yet... Would you like us to run
  'git init'?" prompt, which then hangs forever since the build container has
  no stdin attached to answer it. This affected any project with its own
  `.git` when built with the (default) `eas` engine — not Windows-exclusive
  in principle, but guaranteed to reproduce there given Docker Desktop's
  bind-mount ownership behavior.

**Files modified:** `docker/runner/build-entrypoint.sh`

## v0.9.0 — Native Windows `ebl.exe` (no more WSL2)

**Date:** 2026-07-28
**Type:** Feature

- `ebl.exe` on Windows is now the real `cli/` binary compiled natively for
  Windows — the same source every other platform uses (MSVC + CMake), not a thin
  wrapper that spawned `wsl.exe` into a separately-installed Linux `ebl` inside a
  WSL2 distro. No WSL2 distro, no separate install inside it, no manual "enable
  Docker Desktop WSL integration" toggle — Docker Desktop installed and running is
  the only prerequisite.
- New `cli/src/http_client_win.cpp`: talks to Docker Desktop's Engine API over its
  `\\.\pipe\docker_engine` named pipe (the same endpoint `docker.exe` itself uses)
  — hand-rolled HTTP/1.1 request/response framing over `CreateFileW`/`ReadFile`/
  `WriteFile` with overlapped I/O, since libcurl has no Windows-named-pipe
  transport. Supports both `Content-Length` and chunked response bodies (Docker
  streams `/build`/`/containers/{id}/attach` chunked). `http_client.cpp` split into
  `http_client_unix.cpp` (unchanged libcurl/`CURLOPT_UNIX_SOCKET_PATH` code) and
  `http_client_common.cpp` (`httpGetTcp`/`urlEncode`, shared by both platforms).
- New `cli/src/winpath.*`: translates Windows host paths into the form Docker
  Desktop's Engine API expects as a bind-mount source (`"D:\Projects\App"` →
  `"//d/Projects/App"` — the same conversion the real `docker` CLI performs
  client-side, since the daemon runs inside Docker Desktop's own Linux VM).
  Identity function on every other platform; wired into every bind-mount
  construction site in `docker_client.cpp` and `commands/start.cpp`.
- Ported the remaining POSIX-only code paths to Win32: `config_store.cpp` (config
  now lives at `%APPDATA%\ebl\` instead of `~/.config/ebl/`; fixed a
  Windows-specific bug where the atomic config-save step would have failed with
  `EEXIST` on every save after the first, since plain C `rename()` — unlike POSIX
  `rename(2)` — doesn't replace an existing destination on Windows, now uses
  `MoveFileExA`/`MOVEFILE_REPLACE_EXISTING`), `runner_context.cpp`
  (`GetModuleFileNameA` instead of `/proc/self/exe`), `prompt.cpp` (console
  `ENABLE_ECHO_INPUT` toggling instead of `termios`), `metrics.cpp` (`git`
  invocation via `CreateProcess` instead of `fork`/`exec`/`pipe`; artifact size via
  `std::filesystem::file_size` instead of a raw `stat()` call), `tar_writer.cpp`
  (`std::filesystem::status().permissions()` instead of `stat()`), and
  `color.hpp`/`pull_progress.cpp` (`_isatty`/`_fileno`). `commands/start.cpp` and
  `commands/build.cpp`'s `HOST_UID`/`HOST_GID`/build-container UID/GID hardcode
  `1000`/`1000` on Windows (no POSIX uid/gid to report) — a placeholder pending
  verification against a real Docker Desktop install.
- `windows/launcher/` (the `wsl.exe`-forwarding shim) removed entirely.
  `windows/install.ps1`/`uninstall.ps1` rewritten to drop all WSL2/distro
  provisioning and instead download/extract a `bin/`+`share/` release archive
  (mirroring the `.deb`'s layout) straight to `%LOCALAPPDATA%\Programs\ebl`.
  `windows/installer/ebl.iss` now bundles that same tree instead of running
  `install.ps1` as a WSL-provisioning step.
- `.github/workflows/release.yml`/`ci.yml`: the Windows job now builds `cli/`
  itself (MSVC + vcpkg for `curl`/`openssl`, static triplet so `ebl.exe` ships as a
  single file with no extra DLLs) instead of the old standalone launcher project.

**Files modified:** `cli/src/http_client.hpp`, `cli/src/http_client_unix.cpp`,
`cli/src/http_client_win.cpp`, `cli/src/http_client_common.cpp`,
`cli/src/winpath.hpp`, `cli/src/winpath.cpp`, `cli/src/docker_client.cpp`,
`cli/src/config_store.cpp`, `cli/src/runner_context.cpp`, `cli/src/prompt.cpp`,
`cli/src/metrics.cpp`, `cli/src/tar_writer.cpp`, `cli/src/color.hpp`,
`cli/src/pull_progress.cpp`, `cli/src/main.cpp`, `cli/src/commands/start.cpp`,
`cli/src/commands/build.cpp`, `cli/src/commands/setup.cpp`,
`cli/src/commands/config.cpp`, `cli/CMakeLists.txt`, `windows/install.ps1`,
`windows/uninstall.ps1`, `windows/installer/ebl.iss`,
`.github/workflows/release.yml`, `.github/workflows/ci.yml` (windows/launcher/
removed)

## v0.8.2 — System requirements on the Download page

**Date:** 2026-07-28
**Type:** Enhancement

- New "System requirements" card on `/download` (`ebl_landing_page`), shown before
  the install steps: 16 GB RAM recommended (8 GB works but is tight), 4+ CPU
  cores, 20+ GB free disk, and the Linux/Windows(WSL2)+Docker prerequisite.
  Grounded in real numbers rather than guessed: the runner image is a measured
  6.82GB (`docker images`), the shared Gradle cache volume was measured at 4.5-5.3
  GB after a handful of builds on this machine, and the RAM/CPU guidance mirrors
  Android Studio's own well-known official recommendation for the same
  Gradle/Kotlin/Android SDK toolchain this tool runs headless.

**Files modified:** `ebl_landing_page/app/download/page.tsx`

## v0.8.1 — README/landing-page overhaul, upfront Docker Desktop check on Windows

**Date:** 2026-07-28
**Type:** Enhancement

- `windows/install.ps1` now checks for Docker Desktop *before* touching WSL2 or
  installing anything (via its standard install path plus a registry-uninstall-key
  scan as a fallback, with a new `-SkipDockerCheck` escape hatch) — it never
  installed Docker Desktop itself, but previously only mentioned that as a reminder
  at the very end of a successful run, meaning someone without it would sit through
  the whole WSL2+`ebl` setup only to discover Docker unreachable at `ebl build`
  time. Now it stops immediately with a clear message and a link.
- `README.md` overhauled to read like a proper OSS repo: a centered logo header
  (light/dark variants via `<picture>`+`prefers-color-scheme`, generated from the
  same `ebl_logo.png` used on the landing page — see `docs/assets/`), version/CI/
  license/platform/issues badges, and a contents list. Restructured "Quick start"
  into OS-specific Linux/Windows subsections (previously Linux-only), and added a
  new "Uninstall" section covering both OSes (there was no uninstall
  documentation at all before this). Both Windows sections now lead with the
  Docker Desktop prerequisite rather than mentioning it as an afterthought, to
  match the reordered install.ps1 check.
- Landing page (`ebl_landing_page`): new `components/OSTabs.tsx` (best-effort
  defaults to the visitor's actual OS via `navigator.userAgent`, either tab always
  one click away) powers OS-specific content on `/download` for both install and
  a new Uninstall section (previously Linux-install-only, no uninstall content at
  all). The Docker Desktop prerequisite callout was moved from the bottom of the
  Windows tab to the top, matching install.ps1's reordered check.
- Fixed a real, reproducible SWC/Next.js JSX-compiler quirk found while verifying
  the above: text immediately following a closing inline tag (`</code>`,
  `</strong>`) that wraps across multiple *source* lines before the next tag
  loses its leading space in the compiled output — confirmed via the raw RSC
  flight-payload (the serialized text child was missing the space), not just a
  screenshot artifact, and reproduced identically after a from-scratch dev-server
  restart in a brand-new tab (ruling out stale Fast Refresh/HMR, which had been
  the cause of a similar-looking issue earlier in this project). A single-line
  case with the same tag-then-text shape rendered correctly, isolating the
  wrapping itself as the trigger. Worked around by inserting an explicit `{" "}`
  right after any closing inline tag whose following text run wraps — found and
  fixed 6 real occurrences across `app/docs/page.tsx` and `app/download/page.tsx`
  this way; verified clean by scripting the browser to click through every
  page/OS-tab/install-uninstall combination and regex-scanning each `p`/`li`/`dd`/
  `h1`–`h3` element's own `textContent` for glued words (careful to scope the
  check per inline-text element, not the whole page — a first attempt at
  `document.body.textContent` produced mostly false positives from legitimate
  block-level element boundaries, e.g. sidebar nav text directly abutting section
  text with no separator).

**Files modified:** `windows/install.ps1`, `README.md`,
`ebl_landing_page/app/download/page.tsx`, `ebl_landing_page/app/docs/page.tsx`

**Files added:** `docs/assets/ebl_logo.png`, `docs/assets/ebl_logo-dark.png`,
`ebl_landing_page/components/OSTabs.tsx`

## v0.8.0 — Windows support (WSL2 wrapper)

**Date:** 2026-07-28
**Type:** Feature

- New `windows/` — Windows support, deliberately built as a WSL2 wrapper rather
  than a native Win32 port: Docker Desktop for Windows already runs on a WSL2
  backend by default, so the actual builds are Linux either way, and Docker
  Desktop's WSL integration already exposes a working `/var/run/docker.sock`
  inside an integrated distro. That means the real Linux `ebl` (`cli/`) runs there
  completely unmodified — no named-pipe transport, no POSIX-path porting, no
  termios-hidden-input porting.
  - `windows/launcher/` — `ebl.exe`, a small dependency-free Win32 C++ program
    (no curl/OpenSSL) that forwards `ebl <args>` into the default WSL distro's
    `ebl`. Sets `--cd <windows-cwd>` (wsl.exe translates this itself, so relative
    paths like `ebl build .` need no translation at all) and best-effort
    translates absolute Windows-path *arguments* (`C:\...` -> `/mnt/c/...`, which
    wsl.exe does not do for opaque args). stdio/exit-code/Ctrl-C all pass through
    wsl.exe's own normal console handling — nothing special needed on our end.
  - `windows/install.ps1` — one-line installer (`irm ... | iex`): checks/installs
    WSL2 and a distro if needed (explicitly excludes Docker Desktop's own internal
    `docker-desktop`/`docker-desktop-data` distros from being picked as the
    target — a real bug caught while testing distro-list parsing, since `wsl -l
    -q` doesn't order user distros first), installs the real `ebl` inside that
    distro via the *same* `install.sh`/APT repo every Linux user gets, downloads
    the `ebl.exe` launcher from this repo's latest GitHub Release, and adds it to
    the user's PATH.
  - `windows/uninstall.ps1` — reverses the launcher install; asks before also
    removing the `ebl` package from inside WSL, since that distro may be used for
    other things.
  - `windows/installer/ebl.iss` — an Inno Setup script producing a GUI
    `ebl-setup.exe`. Deliberately thin: it bundles `ebl.exe` plus the same two
    `.ps1` files and just runs them (`[Run]`/`[UninstallRun]`), so install logic
    exists in exactly one place instead of being reimplemented for the GUI path.
  - Both `.ps1` files were rewritten to pure ASCII after `PSScriptAnalyzer`
    flagged `PSUseBOMForUnicodeEncodedFile` on their em-dashes — a script invoked
    via `irm | iex` on Windows PowerShell 5.1 without a BOM can mis-decode
    non-ASCII characters, so ASCII-only is safer than adding a BOM.
- CI (`ci.yml`) gained a `windows-latest` job building the launcher (MSVC) and
  compiling `ebl.iss` (via Chocolatey's Inno Setup package) on every push/PR —
  this environment has neither a Windows runner nor mingw-w64/passwordless sudo
  to cross-compile or install it, so this is the only place these two actually
  get built and verified; reviewed the C++ by hand against documented Win32/CRT
  signatures instead, and verified the PowerShell by parsing it with
  `System.Management.Automation.Language.Parser` plus `PSScriptAnalyzer` (both
  installed portably, no sudo needed) and dry-running the pure-string logic
  (PATH add/dedupe/remove, distro-list filtering) with mocked inputs.
- `release.yml` gained a `windows-build-and-publish` job (needs the existing Linux
  job, since it attaches to the same release rather than creating its own) that
  builds both Windows artifacts and uploads them to the GitHub Release —
  `install.ps1` depends on `ebl.exe` being there at
  `releases/latest/download/ebl.exe`.
- Version management extended to cover this: `windows/launcher/CMakeLists.txt`
  and `windows/installer/ebl.iss`'s `MyAppVersion` are now canonical version
  sources alongside the existing three (see `../CLAUDE.md`).

**Files modified:** `.github/workflows/ci.yml`, `.github/workflows/release.yml`,
`docs/RELEASING.md`, `../CLAUDE.md`

**Files added:** `windows/launcher/CMakeLists.txt`, `windows/launcher/src/main.cpp`,
`windows/install.ps1`, `windows/uninstall.ps1`, `windows/installer/ebl.iss`

## v0.7.2 — Dependency security patches (GUI)

**Date:** 2026-07-28
**Type:** Security

- `next`/`eslint-config-next` bumped `16.2.10` → `16.2.12` (patch release) —
  fixes several HIGH-severity `next audit` advisories (App Router middleware
  bypass, Server Action DoS/SSRF, cache confusion, image-optimization DoS).
- `@typescript-eslint/typescript-estree`'s transitive `minimatch`/`brace-expansion`
  resolved up to `10.2.6`/`5.0.8` (both already within its declared `^10.2.2`
  range — `npm update`, no version bump needed) — fixes GHSA-mh99-v99m-4gvg
  (brace-expansion DoS) for that path.
- **Deliberately left unpatched**, with reasoning:
  - `eslint@9.39.5`'s own `minimatch@3.1.5` (and the same via
    `eslint-plugin-import`/`-jsx-a11y`/`-react`, all still declaring
    `minimatch@^3.1.2`) — no upstream fix exists yet short of `npm audit fix
    --force`'s suggested `eslint@10.8.0`, a breaking major bump that isn't
    guaranteed to fully clear this anyway (the `eslint-plugin-*` packages would
    still need their own independent minimatch-range bump). This is
    devDependency-only tooling (`npm run lint`), never shipped or run in
    production — lower priority than the two fixed above.
  - `sharp <0.35.0` (libvips CVEs), bundled transitively by `next` itself — no
    `next` 16.x release (including the just-applied 16.2.12, the latest) fixes
    this yet; `npm audit fix --force`'s suggested fix is downgrading to
    `next@14.2.35`, a two-major-version rollback that would almost certainly
    break this app and isn't a reasonable trade-off for a libvips CVE. This app
    doesn't use `next/image` anywhere (checked), so the vulnerable `sharp`
    binary sits in `node_modules` but is never actually invoked at runtime.
  - Revisit both next time `npm audit` is run — waiting on upstream releases.

**Files modified:** `expo-builder-gui/package.json`, `expo-builder-gui/package-lock.json`

## v0.7.1 — GUI About page

**Date:** 2026-07-28
**Type:** Feature

- New `/about` page in the GUI, linked from the header nav next to Builds/History —
  the web-GUI counterpart of `ebl --about` (v0.7.0). Shows version (read from
  `expo-builder-gui/package.json` via `resolveJsonModule`, so it can't drift from
  the actual shipped build), developer, license, and a link to the GitHub repo.
  Plain server component, no new dependencies — matches the existing
  `rounded-lg border border-border bg-surface` card style used on the history page.

**Files modified:** `expo-builder-gui/app/about/page.tsx` (new),
`expo-builder-gui/app/layout.tsx`

## v0.7.0 — `ebl --about`

**Date:** 2026-07-28
**Type:** Feature

- New top-level `ebl --about` (alias: `ebl about`) prints project name/version,
  a one-line description, developer (`41vi4p`), license (GPL-3.0), and the GitHub
  repository URL. Listed alongside `-h`/`--help`/`-v`/`--version` in
  `printTopLevelUsage()`.

**Files modified:** `cli/src/main.cpp`

## v0.6.10 — Removed the configurable Docker Hub namespace entirely

**Date:** 2026-07-28
**Type:** Refactor

- Per explicit request: `ebl config`'s "Docker Hub namespace" prompt is gone, and
  `EblConfig::dockerHubNamespace` no longer exists as a field. Now that
  `runnerImage()` was already hardcoded to `41vi4p/...` regardless of this setting
  (v0.6.9), `orchestratorImage()`/`webImage()` were the only things left reading
  it — there was no real use case for pointing those at a different namespace
  either, so the whole concept (field, prompt, load/save, summary line) is removed
  rather than leaving an unused setting in the wizard.
- Old config files that still have a `dockerHubNamespace` key are unaffected —
  `loadConfig()` simply doesn't look for it anymore, and an unrecognized JSON key
  is harmless.
- Note this is unrelated to `docker-compose.yml`'s `DOCKERHUB_NAMESPACE` env var
  (the docker-compose local-dev path) — that's a separate mechanism and still
  works as before; only the CLI's `ebl config`/`EblConfig` namespace concept was
  removed.

**Files modified:** `cli/src/config_store.hpp`, `cli/src/config_store.cpp`,
`cli/src/commands/config.cpp`, `cli/src/commands/setup.cpp`,
`cli/src/commands/build.cpp`, `README.md`, `CLAUDE.md`, `docs/DOCKER.md`

## v0.6.9 — Interactive Expo token prompt + project-local token file; Ctrl-C handling; runner image no longer follows the configured Docker Hub namespace

**Date:** 2026-07-28
**Type:** Fix

- `ebl build` previously had no SIGINT/SIGTERM handling at all — a Ctrl-C killed the
  CLI process but left the build container running, unnoticed, indefinitely. This is
  almost certainly how the earlier three-container wedge incident actually started:
  interrupting a build and re-running it, not realizing the first container was
  still alive and would go on to contend with the second/third over the shared
  npm-cache lock (see v0.6.7).
  - A signal handler now sets an async-signal-safe flag; a small watcher thread
    polls it and force-removes the container (`removeContainer`'s existing
    `?force=1` handles a still-running container fine), which is what unblocks the
    main thread's blocking `waitContainer()` call — there's no other clean
    cancellation point on a bare `/containers/{id}/wait` libcurl request.
  - Reports "Build cancelled" and exits with 130 (128+SIGINT, standard shell
    convention) instead of the normal success/failure summary.
  - Prints a one-line "Press Ctrl-C to cancel" hint right after the container id,
    so this is discoverable without reading the source.
- **Separately**, per explicit user request: `EblConfig::runnerImage()` no longer
  derives from the configurable `dockerHubNamespace` — it's now hardcoded to
  `41vi4p/expo-builder-local-runner:latest` always. `orchestratorImage()`/
  `webImage()` are unaffected (still namespace-based) — the runner is the large,
  generic Android-toolchain image always published from the canonical upstream
  account, so someone forking this project under their own namespace (to publish
  their own orchestrator/web images) has no reason to also need to republish that
  same runner image. `--runner-image` still overrides this explicitly if needed.
- Also fixed a stale help-text line left over from v0.6.5's fallback fix (`ebl
  build --help` still said the no-config fallback was the bare
  `expo-builder-local-runner:latest`, when it's actually been the namespaced tag
  since that fix).
- **Also**: `ebl build` gained a project-local, gitignored token file
  (`.ebl-token`, plaintext, 0600) as a new resolution source, and prompts
  interactively for a token (hidden input, like `ebl config`'s) when none of the
  existing sources have one and the engine actually needs one.
  - Resolution order is now: `--expo-token` → `EXPO_TOKEN` → `.ebl-token` in the
    project root → the saved per-owner/default token from `ebl config` → (if still
    empty and needed) an interactive prompt.
  - "Needed" mirrors `build-entrypoint.sh`'s own `auto` gating (v0.6.6): `eas`
    always needs one, `auto` needs one only if the project has an `eas.json`,
    `gradle` never does — so this doesn't prompt for projects that don't use EAS.
  - After the prompt, offers to save the entered token to `.ebl-token` for future
    builds of this project; if accepted, also appends `.ebl-token` to the
    project's `.gitignore` (creating it if missing, skipping if already present) —
    the same "auto-gitignore a tool-generated file in the project" pattern
    `ebl_builds/` already uses, just done from the CLI side instead of
    `build-entrypoint.sh`'s setup phase, since this needs to happen before any
    container even exists.
  - `promptString`/`promptInt`/`promptHidden` (previously private to
    `commands/config.cpp`'s wizard) moved to a new shared `prompt.hpp`/`.cpp` so
    `build.cpp` doesn't duplicate the termios-based hidden-input logic.

**Files modified:** `cli/src/commands/build.cpp`, `cli/src/config_store.hpp`,
`cli/src/prompt.hpp` (new), `cli/src/prompt.cpp` (new),
`cli/src/commands/config.cpp`, `cli/CMakeLists.txt`

## v0.6.8 — Default build engine changed from `auto` to `eas`

**Date:** 2026-07-28
**Type:** Enhancement

- The default `--engine` (CLI) and the GUI's initial engine-selector value are now
  `eas` instead of `auto` — user preference, since most of their projects are
  EAS-managed and typing `--engine eas` on every build was more friction than it
  was worth. `--engine auto`/`--engine gradle` (CLI) or the Gradle/Auto buttons
  (GUI) still work exactly as before if a project doesn't want EAS.
- Note this is a plain engine selection, not `auto` — it will always attempt EAS
  regardless of whether the project has an `eas.json` or a resolvable token, and
  fail with `build-entrypoint.sh`'s existing `"ENGINE=eas requires an EXPO_TOKEN"`
  error if neither is available. For a project that never uses EAS, pass
  `--engine gradle` (or `--engine auto`, which does check for `eas.json`+token
  before falling back — see v0.6.6).

**Files modified:** `cli/src/commands/build.cpp`,
`expo-builder-gui/components/BuildConfigForm.tsx`

## v0.6.7 — Refuse to start a second concurrent build of the same project

**Date:** 2026-07-28
**Type:** Fix

- Neither `ebl build` nor the orchestrator's `startBuild()` had any guard against
  starting a second build of the same project while one was already running.
  Both containers bind the same shared `expo-builder-*-npm-cache`/`gradle-cache`
  volumes, so concurrent builds don't fail cleanly — they contend on npm's own
  cache lock and both effectively wedge at "Installing dependencies" indefinitely,
  visible as near-0% CPU containers that even `docker rm -f`/`kill -9` can
  eventually struggle to reap once wedged that way for long enough.
- **CLI**: every build container is now labeled with its `appPath` (Docker label
  `com.expo-builder-local.app-path`, set in `createContainer`). A new
  `DockerClient::findRunningBuildContainerByAppPath()` queries running containers
  by that label; `ebl build` checks it before pulling/building the runner image or
  creating a container, and fails fast with the existing container's id and a
  `docker stop` hint if one's already running for that path.
- **Orchestrator**: `startBuild()` now checks a new `db.activeBuildForAppPath()`
  query (any `queued`/`starting`/`running` build for the same `app_path`) and
  throws a `ValidationError` if one exists — protects the GUI the same way, and
  also covers the case where `MAX_CONCURRENT_BUILDS` is configured above 1 for
  cross-project parallelism (which wouldn't otherwise stop two builds of the
  *same* project from both being admitted).
- Found while debugging three simultaneously-running, wedged build containers on
  a real machine — all three were `ebl build .` invocations of the same project,
  run back-to-back without realizing the first was still in flight.

**Files modified:** `cli/src/docker_client.hpp`, `cli/src/docker_client.cpp`,
`cli/src/commands/build.cpp`, `orchestrator/src/store/db.ts`,
`orchestrator/src/build/manager.ts`

## v0.6.6 — "auto" engine now requires `eas.json` before preferring EAS

**Date:** 2026-07-28
**Type:** Fix

- `docker/runner/build-entrypoint.sh`'s `auto` engine resolution previously picked
  EAS whenever an `EXPO_TOKEN` was present, full stop — no check that the project
  actually has an `eas.json` to pull a build profile from. That was a reasonable
  proxy when a token being set was rare, but now that `ebl config`/the GUI can save
  a default token and per-owner tokens (auto-selected via `app.json`'s `owner`
  field — see v0.6.0), *some* token resolves for far more projects, including ones
  that never touch EAS at all. Without this change, `auto` would wrongly try (and
  fail) `eas build --local` on a plain Gradle-only project just because a token
  happened to be configured for its owner/account.
- `auto` now requires **both** `EXPO_TOKEN` **and** `${APP_DIR}/eas.json` existing
  before resolving to `eas`; otherwise it builds with Gradle, same as before.
- Updated `README.md`'s Build engines table and the GUI's engine-selector hint
  (`BuildConfigForm.tsx`) to describe the corrected rule.

**Files modified:** `docker/runner/build-entrypoint.sh`, `README.md`,
`expo-builder-gui/components/BuildConfigForm.tsx`

## v0.6.5 — Fix `ebl build` falling back to a non-namespaced runner image tag; atomic config save

**Date:** 2026-07-28
**Type:** Fix

- `ebl build`'s runner-image resolution fell back to a hardcoded literal
  `"expo-builder-local-runner:latest"` (no Docker Hub namespace) whenever
  `loadConfig()` returned `nullopt` — e.g. when `~/.config/ebl/config.json` is
  missing, or empty/corrupt. That tag was never published under the bare name (see
  v0.6.1's namespace-default fix), so it 404'd on pull and fell through to building
  the ~6.8GB image from scratch — needlessly, since the correctly-namespaced image
  was already present locally. `setup.cpp`/`start.cpp` didn't have this bug (they
  already use `loadConfig().value_or(EblConfig{})`); `build.cpp`'s runner-image line
  now does the same, so the fallback always matches `EblConfig`'s real default
  namespace instead of drifting from it.
- Root cause of the empty config file: `saveConfig()` truncated `config.json` in
  place before writing the new content, so a disk-full condition (or a kill/crash)
  partway through a save could leave a 0-byte file — which `loadConfig()` correctly
  treats as "no config", triggering the bug above. Fixed by writing to a `.tmp`
  sibling file and `rename()`-ing it over the real path (atomic on the same
  filesystem) — a save can now only ever land the fully-written file or leave the
  previous one untouched, never a truncated one.
- Found while debugging a real `ebl build .` failure: a disk-full condition
  (99% full root filesystem) had zeroed the user's config.json, which triggered
  the bare-tag fallback, which triggered a from-scratch image build, which then hit
  `apt-get update` GPG "invalid signature" errors under the same disk pressure —
  one connected failure chain, not three unrelated ones.

**Files modified:** `cli/src/commands/build.cpp`, `cli/src/config_store.cpp`

## v0.6.4 — Fix duplicate React keys / legend entries in resource charts

**Date:** 2026-07-28
**Type:** Fix

- Console error: `Encountered two children with the same key, "Received"` (and
  similarly for every other series) coming from `ResourceCharts.tsx`'s custom
  tooltip. Each series is intentionally rendered as both an `Area` (glow fill) and
  a `Line` (crisp stroke) sharing the same `name` — recharts hands the tooltip one
  payload entry per rendered component, so two entries share the same name/key per
  series, and `ChartTooltip` mapped over all of them keyed by `entry.name`.
- Also explains a smaller cosmetic bug visible in the legends (e.g. "● CPU % ● CPU
  %", "● Received ● Received") — same root cause, just not previously reported.
- Fixed both: `ChartTooltip` now dedupes `payload` by `name` before rendering, and
  every `Area` got `legendType="none"` so only the paired `Line` contributes a
  legend entry — one item per series instead of two identical ones.
- Verified live: reloaded the build page and hovered the charts with the browser
  console open — no more duplicate-key warning, legends show one entry per series.

**Files modified:** `expo-builder-gui/components/ResourceCharts.tsx`

## v0.6.3 — Fix cleanup deleting a developer's own `credentials.json`

**Date:** 2026-07-28
**Type:** Fix

- `docker/runner/build-entrypoint.sh`'s `cleanup()` trap unconditionally deleted
  `${APP_DIR}/credentials.json` at the end of *every* build, regardless of engine,
  signing mode, or whether this run ever wrote that file itself. That's fine when
  ebl's own `write-eas-credentials.js` created it (EAS engine + release signing +
  an ebl-managed keystore) — it's supposed to be ephemeral there. But a developer
  using the EAS engine with debug signing (or one whose `eas.json` already sets
  `credentialsSource: "local"`) may have their own `credentials.json` committed at
  the project root, which ebl never touches or creates in that path — yet it was
  being silently deleted from their project folder after every single build.
- Fixed by only removing `credentials.json` in cleanup when a new
  `CREDENTIALS_JSON_WRITTEN` flag is set, which happens right before
  `write-eas-credentials.js` is invoked (before, not after, so a partial write on
  script failure is still cleaned up) — i.e. only in the one path that actually
  creates the file. `android/keystore.properties` and `android/app/release.keystore`
  didn't need the same guard: they only ever exist inside the `android/` directory
  this same run just regenerated via `expo prebuild --clean`, so unconditionally
  removing them was already safe.
- Found while walking through what happens when a project already has its own
  `credentials.json` and is built with the EAS engine + debug signing — not
  reported as a live failure, caught by code review before it could bite anyone.

**Files modified:** `docker/runner/build-entrypoint.sh`

## v0.6.2 — GUI: fix live phase timers showing 0s, dead space beside the log

**Date:** 2026-07-28
**Type:** Fix

- **Phase durations always read "0s" while watching a build live.** The build page's
  WebSocket handler (`lib/useBuildSocket.ts`) appended a new phase entry on every
  `"phase"` message but never closed out the *previous* one's `endedAt` in the
  client's local state. `BuildTimeline`'s elapsed-time calc falls back to
  `record.startedAt` when a phase isn't active and has no `endedAt` — so every
  completed step showed `startedAt - startedAt = 0` for the rest of that live
  session (a page refresh masked it, since `getBuild()` re-fetches the real,
  already-closed timestamps from the DB). Fixed by closing any still-open phase in
  local state the same way the backend's `endOpenPhases` + `insertPhase` pair does,
  right before appending the new one.
- **Dead whitespace beside the live log while a build is running.** `MetricsPanel`
  intentionally renders nothing until a build reaches `success`/`failed`, but its
  grid column (`xl:col-span-2`) was still reserved the whole time, so the log panel
  stopped at 3/5 width with an empty gap next to it for the entire build. Fixed by
  only splitting into the two-column layout once there's actually something to show
  in that column — the log now fills the full row while a build is in progress, and
  reflows into the 3/5 + 2/5 split once metrics appear.
- Since the log panel's width now changes at runtime (full-width → 3/5), added a
  `ResizeObserver` in `LiveLogs.tsx` so its xterm instance re-fits on any container
  resize, not just a browser window resize (the only case it previously handled) —
  otherwise the terminal would keep the stale wider dimensions after the layout
  shrinks it back down.
- Also reordered the build page (`app/build/[id]/page.tsx`): "Resource usage" charts
  now sit above the log/metrics row instead of below it.
- Verified live end-to-end (not just typechecked): ran the orchestrator + GUI dev
  servers locally and drove a real Gradle build of CanteenApp through the browser —
  confirmed non-zero, correctly-frozen phase durations for completed steps, a live-
  ticking timer for the active phase, the log filling full width mid-build, and the
  chart-above-log ordering.

**Files modified:** `expo-builder-gui/lib/useBuildSocket.ts`,
`expo-builder-gui/app/build/[id]/page.tsx`, `expo-builder-gui/components/LiveLogs.tsx`

## v0.6.1 — Fix ENOENT on the artifact after a successful build

**Date:** 2026-07-28
**Type:** Fix

- After a successful build, both the orchestrator and the CLI failed with
  `ENOENT: no such file or directory, stat '/work/app/ebl_builds/v.../....apk'`
  (orchestrator: "Build succeeded but metrics extraction failed"; CLI: "Artifact
  not found at ...") even though the build genuinely succeeded and the artifact was
  sitting right there in `<project>/ebl_builds/`.
- Root cause: `docker/runner/build-entrypoint.sh`'s `@@ARTIFACT:` marker reports the
  artifact's path as the *build container* sees it (rooted at `APP_DIR`, i.e.
  `/work/app/...` — see `docker-entrypoint.sh`'s `WorkingDir`/bind mount). Both
  `orchestrator/src/build/manager.ts` (parsing the marker) and
  `cli/src/commands/build.cpp` (same) used that path as-is against the *host*
  filesystem — where `/work/app` doesn't exist — instead of translating it back to
  the real host directory the container's `APP_DIR` was bind-mounted from
  (`params.appPath`/`build.appPath`). Metrics extraction (`stat`, SHA-256) and the
  GUI's `/api/builds/:id/artifact` download route were both affected; only metrics
  extraction had actually been exercised before now.
- Fixed by translating the marker path immediately after it's parsed, in exactly
  one place per side: `manager.ts`'s new `toHostArtifactPath()` (using the new
  exported `CONTAINER_APP_DIR` constant from `docker/runner.ts`, replacing three
  places that previously hardcoded the `/work/app` literal separately) and
  `build.cpp`'s new `toHostArtifactPath()` (using the new `ebl::kContainerAppDir`
  constant from `docker_client.hpp`, same dedup). Everything downstream
  (`BuildRecord.artifactPath`, the download route, metrics) now sees a real host
  path.
- If you hit this on a build that otherwise succeeded, the artifact is already
  sitting in `ebl_builds/` and is safe to use as-is — only this tool's own
  size/SHA-256/version bookkeeping (and the marked status) was wrong, not the APK/AAB
  itself. A fresh build now records success correctly.

**Files modified:** `orchestrator/src/docker/runner.ts`,
`orchestrator/src/build/manager.ts`, `cli/src/docker_client.hpp`,
`cli/src/docker_client.cpp`, `cli/src/commands/build.cpp`

## v0.6.0 — Per-account Expo tokens, auto-selected by project owner

**Date:** 2026-07-28
**Type:** Feature

- Building apps under more than one EAS account (e.g. a personal account and an
  organization) previously meant passing `--expo-token`/`EXPO_TOKEN` by hand per
  build, or overwriting the single saved token in `ebl config` every time you
  switched apps.
- `detectExpoProject` (both `cli/src/detect.cpp` and
  `orchestrator/src/build/detect.ts`) now also reads `app.json`'s `expo.owner`
  field (the EAS account slug a project is published under) into a new `owner`
  field on `ExpoProjectInfo`.
- **CLI:** `EblConfig` (`cli/src/config_store.hpp`) gains `expoTokensByOwner` — a
  list of `{owner, token}` pairs alongside the existing single `expoToken` (now the
  default/fallback). `ebl config` loops to add/update/remove per-owner entries.
  `ebl build` resolves the token via `EblConfig::expoTokenFor(owner)`: explicit
  `--expo-token`/`EXPO_TOKEN` still wins, then an exact owner match, then the
  default token. Prints which owner's token was auto-selected when one is used.
- **Orchestrator:** new `expo_tokens` SQLite table (owner `UNIQUE`, empty string =
  default entry), encrypted at rest the same way keystore passwords are
  (`util/crypto.ts`). New `GET/POST /api/expo-tokens` and
  `DELETE /api/expo-tokens/:id` routes (`routes/expoTokens.ts`) — list/create/
  delete, never returning the token itself. `build/manager.ts`'s `startBuild`
  resolves a per-build token the same way as the CLI (per-build override → exact
  owner match → saved default entry), ahead of the existing `config.defaultExpoToken`
  env-var fallback in `docker/runner.ts`, which is unchanged.
- **GUI:** new `ExpoTokenManager` component (modeled on `KeystoreManager`), wired
  into `BuildConfigForm`'s EAS-token section — lists saved accounts, highlights
  which one (if any) matches the currently-selected project's detected owner, and
  lets you add/remove entries without leaving the build form. The manual token
  field becomes an explicit per-build override.
- `lib/types.ts` (GUI) and `orchestrator/src/types.ts` updated in lockstep per the
  usual manual-sync rule (`ExpoProjectInfo.owner`, new `ExpoTokenRecord`/
  `ExpoTokenSecret`).

**Files modified:** `cli/src/detect.hpp`, `cli/src/detect.cpp`,
`cli/src/config_store.hpp`, `cli/src/config_store.cpp`,
`cli/src/commands/config.cpp`, `cli/src/commands/build.cpp`,
`orchestrator/src/types.ts`, `orchestrator/src/build/detect.ts`,
`orchestrator/src/store/db.ts`, `orchestrator/src/routes/expoTokens.ts`,
`orchestrator/src/server.ts`, `orchestrator/src/build/manager.ts`,
`expo-builder-gui/lib/types.ts`, `expo-builder-gui/lib/api.ts`,
`expo-builder-gui/components/ExpoTokenManager.tsx`,
`expo-builder-gui/components/BuildConfigForm.tsx`, `README.md`

## v0.5.5 — `docker pull`-style in-place progress for image pulls

**Date:** 2026-07-28
**Type:** Enhancement

- `ebl setup`/`ebl start`/`ebl build` (runner-image fallback pull) all printed one
  new line per Docker pull-progress event, so a fresh pull scrolled the terminal
  continuously (dozens of lines per layer as it moved through Waiting → Downloading →
  Verifying Checksum → Extracting → Pull complete).
- Added `cli/src/pull_progress.{hpp,cpp}` (`PullProgressRenderer`): tracks one line
  per layer id and redraws it in place with ANSI cursor-up + clear-line + redraw,
  the same technique `docker pull` itself uses, so each layer occupies exactly one
  line that updates rather than scrolls. Falls back to plain line-by-line output
  when stdout isn't a TTY (piped/redirected), matching the real CLI's behavior.
- `DockerClient::pullImage`'s callback now passes `(id, status, progress)`
  separately instead of one pre-flattened string, since the renderer needs the
  layer id to know which line to update — updated all three call sites
  (`setup.cpp`, `start.cpp`, `build.cpp`) accordingly.
- Verified against a real fresh pull (`docker rmi` + re-pull): terminal output
  contains the expected `ESC[nA`/`ESC[2K`/`ESC[nB` sequences updating each layer's
  line in place.

**Files modified:** `cli/src/pull_progress.hpp`, `cli/src/pull_progress.cpp`,
`cli/src/docker_client.hpp`, `cli/src/docker_client.cpp`,
`cli/src/commands/setup.cpp`, `cli/src/commands/start.cpp`,
`cli/src/commands/build.cpp`, `cli/CMakeLists.txt`

## v0.5.4 — Default Docker Hub namespace: `41vi4p`

**Date:** 2026-07-28
**Type:** Fix

- `cli/src/config_store.hpp`'s `EblConfig::dockerHubNamespace` default was still the
  placeholder `"ebllocal"`, even though images are actually published under `41vi4p`
  (confirmed live on Docker Hub, e.g. `41vi4p/expo-builder-local-orchestrator`). A
  fresh `ebl setup`/`ebl start` with no saved config would try to pull the wrong,
  nonexistent namespace and fail.
- Changed the default to `"41vi4p"`. Note this only affects *new* configs — anyone
  who already ran `ebl config` has `dockerHubNamespace` persisted in
  `~/.config/ebl/config.json` and needs to re-run `ebl config` (or edit the file) to
  pick up the new default.
- `docker-compose.yml`, `.env.example`, and `scripts/publish-images.sh` still use
  `ebllocal` as their placeholder default deliberately — those are for local
  contributor builds under a namespace the contributor sets themselves, not for
  installed-CLI end users pulling published images.

**Files modified:** `cli/src/config_store.hpp`

## v0.5.2 — README: split APT install into its own copy-pasteable block

**Date:** 2026-07-28
**Type:** Refactor

- Quick start's install step used to bury the manual APT-repo commands as
  commented-out alt lines inside the `install.sh` code fence — not copy-pasteable
  as-is. Split into three clearly labeled install paths (APT repo, one-line
  installer, direct `.deb` download), each its own runnable code block.
- No functional change — documentation only.

**Files modified:** `README.md`

## v0.5.1 — Patch base-OS packages in all three Docker images

**Date:** 2026-07-23
**Type:** Security

- Every image now upgrades its base-distro packages at build time, not just the
  ones we explicitly install — a stock `ubuntu:24.04`/`node:22-alpine` layer can
  already have known CVEs fixed upstream that our targeted `apt-get
  install`/`apk add` calls never touch.
- `docker/runner/Dockerfile` (Ubuntu 24.04): added `apt-get upgrade -y` right after
  the initial `apt-get update`, before installing our own packages, in the same
  layer (so the layer cache still invalidates together and `rm -rf
  /var/lib/apt/lists/*` still cleans up after both).
- `orchestrator/Dockerfile` and `expo-builder-gui/Dockerfile` (both `node:22-alpine`,
  both the `deps` and `runtime` stages): added `apk upgrade --no-cache` as the first
  step in each stage, ahead of any `apk add`/`COPY`. `--no-cache` fetches a
  temporary index instead of persisting `/var/cache/apk`, matching how `apk add
  --no-cache` was already used elsewhere in these files, so image size is unaffected.
- No functional/API changes — this only affects what's baked into the base OS
  layers of published images going forward.
- Follow-up fix, found by a real CI run of `docker/runner/Dockerfile`: recent
  `ubuntu:24.04` point releases ship a default non-root `ubuntu` user/group already
  occupying UID/GID 1000, which made the existing `groupadd -g 1000 builder` step
  fail with `groupadd: GID '1000' already exists` (exit code 4) — unrelated to the
  `apt-get upgrade` change above, just newly exposed by a fresh base-image pull.
  Fixed by removing the base image's `ubuntu` user/group first (`userdel -r ubuntu`,
  `groupdel ubuntu`, both no-ops on older base images that don't have them) before
  creating our own UID/GID-1000 `builder` user. Verified in isolation: a fresh
  `ubuntu:24.04` container confirms the default `ubuntu:1000:1000` entries exist,
  and the userdel/groupdel-then-groupadd/useradd sequence completes cleanly,
  producing the expected `builder` UID/GID 1000.

**Files modified:** `docker/runner/Dockerfile`, `orchestrator/Dockerfile`,
`expo-builder-gui/Dockerfile`, `orchestrator/package.json`,
`expo-builder-gui/package.json`, `cli/CMakeLists.txt`

## v0.5.0 — Automated Docker Hub publishing + CI build check

**Date:** 2026-07-23
**Type:** Feature

- New `.github/workflows/docker-publish.yml` ("Build and publish Docker images"):
  builds and pushes all three images (runner, orchestrator, web) to Docker Hub on
  every `v*` tag, via a matrix over three different build contexts (adapting a
  single-image reference workflow, since this project has three). `linux/amd64`
  only, deliberately — no QEMU/multi-arch, since the runner image's full Android
  SDK/NDK download would be slow and untested under cross-platform emulation.
  Per-image GHA build-cache scoping (`scope=${{ matrix.image }}`) so the three
  parallel matrix legs don't collide over one shared cache namespace. Fails fast if
  `DOCKERHUB_USERNAME`/`DOCKERHUB_TOKEN` secrets aren't set, same pattern as
  `release.yml`'s existing checks. New `docs/DOCKER.md` for the one-time secret
  setup. `scripts/publish-images.sh` (the manual path) is unchanged and still useful
  for local-only builds.
- New `.github/workflows/ci.yml`: a deliberately minimal build-verification check —
  `npm run build` in `expo-builder-gui/` on every push/PR. No CLI or orchestrator
  build check, no test suite, by explicit request — this is meant to catch obvious
  frontend breakage fast, not replace `release.yml`'s more thorough (and much
  slower) release-time verification.
- Fixed a real, live vulnerability along the way: Dependabot flagged PostCSS's
  unescaped-`</style>` XSS (GHSA-qx2v-qp2m-jg93, patched in 8.5.10) in
  `expo-builder-gui`. Root cause, confirmed directly (not just from the alert text):
  `next@16.2.10` pins postcss to an *exact* `8.4.31`, which npm can't dedupe against
  the already-safe top-level `8.5.x` Tailwind needs, leaving a vulnerable nested
  copy at `next/node_modules/postcss`. Fixed with an npm `overrides` entry
  (`"postcss": "^8.5.10"`) — forces the nested copy to the safe, already-proven-
  working version without touching Next's own version at all, unlike Dependabot's
  auto-suggested fix path (which would have downgraded Next to 9.3.3). Verified: only
  one deduped `postcss` version remains in the tree, `npm audit` no longer flags it,
  and `npm run build` still succeeds.

**Files modified:** new `.github/workflows/docker-publish.yml`, new
`.github/workflows/ci.yml`, new `docs/DOCKER.md`; `expo-builder-gui/package.json`
(`overrides.postcss`), `expo-builder-gui/package-lock.json`; `README.md` ("Docker Hub
images" section), `CLAUDE.md`; `orchestrator/package.json`,
`expo-builder-gui/package.json`, `cli/CMakeLists.txt` (version bump).

## v0.4.3 — Fix: root-owned build output blocked the next step

**Date:** 2026-07-23
**Type:** Fix

- The v0.4.2 fix (same-path bind mount) got `cmake --install` reading the right
  paths, but it then failed writing `cli/build/install_manifest.txt`: "Permission
  denied." Root cause: the container runs as root (needed for `apt-get`), so every
  file it wrote into the bind-mounted `cli/build/` — including via the earlier
  configure/build/cpack step — was root-owned on the host too; the following step
  runs as the unprivileged `runner` user, which can't write into a root-owned
  directory.
- Fix: capture the host's UID/GID before entering the container
  (`-e HOST_UID="$(id -u)" -e HOST_GID="$(id -g)"`) and `chown -R
  "${HOST_UID}:${HOST_GID}" .` the build output as the last thing the container does,
  while it still has root to do so. Verified the mechanism in isolation (touch a file
  as root in a bind mount, confirm the chown is visible with the right ownership from
  the host side) before relying on it, rather than just reasoning about it.

**Files modified:** `.github/workflows/release.yml`; `orchestrator/package.json`,
`expo-builder-gui/package.json`, `cli/CMakeLists.txt` (version bump).

## v0.4.2 — Fix: install-tree staging failed outside the build container

**Date:** 2026-07-23
**Type:** Fix

- The v0.4.1 release workflow got further but failed at "Stage a plain install tree":
  `file INSTALL cannot find "/repo/cli/build/ebl": No such file or directory.` Root
  cause: the previous step configured/built inside a container with the repo
  bind-mounted at `/repo`, and CMake bakes the build directory's *absolute* path into
  the generated `cmake_install.cmake` (verified directly — `grep`'d a locally-built
  `cmake_install.cmake` and confirmed it hardcodes `file(INSTALL ... FILES
  "<exact build dir>/ebl")`). The next step then ran `cmake --install` on that same
  `cli/build/` directory *outside* the container, on the bare runner, where it sits at
  a different absolute path (`$GITHUB_WORKSPACE/...`) — so the baked-in path didn't
  resolve. The same class of bug this project already documented for Docker bind
  mounts elsewhere (`ALLOWED_ROOTS` / same-path-both-sides), just inside CI this time.
- Fix: mount the container at the *same* absolute path on both sides
  (`-v "$PWD":"$PWD" -w "$PWD/cli"` instead of `-v "$PWD":/repo -w /repo/cli`), so
  anything CMake bakes in during the in-container configure/build step stays valid
  when later steps touch the same directory outside the container.

**Files modified:** `.github/workflows/release.yml`; `orchestrator/package.json`,
`expo-builder-gui/package.json`, `cli/CMakeLists.txt` (version bump).

## v0.4.1 — Fix: `.deb` build missing `file` in the pinned container

**Date:** 2026-07-23
**Type:** Fix

- The first real run of the v0.4.0 release workflow failed: `CPackDeb: file utility
  is not available. CPACK_DEBIAN_PACKAGE_SHLIBDEPS and
  CPACK_DEBIAN_PACKAGE_GENERATE_SHLIBS options are not available.` CPack's DEB
  generator shells out to the `file` command to auto-detect runtime library
  dependencies (`libcurl4t64`, `libssl3t64`, etc.) — present on this host (where it
  had been validated manually) but not in a minimal `ubuntu:24.04` Docker base image,
  which is what CI actually builds in.
- Fix: added `file` to the `apt-get install` line in `.github/workflows/release.yml`'s
  build step. Reproduced the exact failure and the fix in a fresh `ubuntu:24.04`
  container locally (not just inferred from the error message) before pushing.
- The `v0.4.0` tag already points at the broken commit; tags aren't moved once
  published (no force-push), so this ships as a fresh `v0.4.1` tag instead of
  retagging `v0.4.0`.

**Files modified:** `.github/workflows/release.yml`; `orchestrator/package.json`,
`expo-builder-gui/package.json`, `cli/CMakeLists.txt` (version bump).

## v0.4.0 — Signed APT repository via GitHub Pages

**Date:** 2026-07-23
**Type:** Feature

- **Real, signed APT repository**, not just a downloadable `.deb`: `.github/
  workflows/release.yml` (renamed "Build and publish APT repository") now assembles a
  proper repo tree (`pool/`, `dists/stable/main/binary-amd64/{Packages,Packages.gz}`)
  and GPG-signs the `Release` file (`Release.gpg` + `InRelease`) the way `apt` itself
  verifies — checked automatically on every install once a user has added the repo,
  not just an optional manual `dpkg-sig --verify`. Published to the `gh-pages` branch
  under `/apt` via `peaceiris/actions-gh-pages`, served at
  `https://41vi4p.github.io/expo-builder-local/apt`. Supersedes the previous
  `dpkg-sig`-signed-single-`.deb` approach from v0.3.0.
- The `.deb` is still built with our existing CMake+CPack pipeline (not switched to
  `fpm`/Ruby) — kept `dpkg-shlibdeps` auto-detecting runtime deps — but now runs
  inside a pinned `ubuntu:24.04` container in CI, matching the host this was
  validated against locally, for reproducibility.
- The workflow still also creates a GitHub Release with the `.deb` + a plain tarball +
  `SHA256SUMS.txt` attached, as a direct-download fallback for anyone who'd rather not
  add the repo.
- `install.sh` now prefers adding the hosted repo (checks the repo is actually live
  first) over downloading a one-off `.deb`, so installs default to the path that also
  gets future releases via a plain `apt upgrade`; falls back to the old direct-
  download behavior if the repo isn't reachable yet or `apt` isn't available.
- New `docs/APT_REPO_SETUP_GUIDE.md`: the one-time setup this all depends on —
  generating a *passphrase-less* signing key (deliberately, to avoid fragile
  non-interactive-passphrase CI plumbing), registering `APT_GPG_PRIVATE_KEY` as a repo
  secret, committing the public half at `docs/apt/pubkey.gpg`, enabling GitHub Pages.
  `docs/RELEASING.md` slimmed down to focus on cutting a release, pointing here for
  the prerequisite setup instead of duplicating it.
- The workflow fails fast (`::error::`) if `docs/apt/pubkey.gpg` or the
  `APT_GPG_PRIVATE_KEY` secret aren't present yet, rather than silently publishing an
  unsigned or inconsistently-signed repo.

**Files modified:** `.github/workflows/release.yml` (rewritten); new
`docs/APT_REPO_SETUP_GUIDE.md`, new `docs/apt/README.md` (placeholder for the
user-supplied `pubkey.gpg`); `docs/RELEASING.md` (slimmed, points to the setup guide);
`install.sh` (apt-repo-first logic); `README.md` (Quick start + new "APT repository"
section + troubleshooting entries); `CLAUDE.md`; `orchestrator/package.json`,
`expo-builder-gui/package.json`, `cli/CMakeLists.txt` (version bump).

## v0.3.0 — Docker Hub distribution, CLI subcommands, `ebl_builds/` versioning

**Date:** 2026-07-22
**Type:** Feature

- **CLI restructured into subcommands**: `ebl setup`, `ebl config`, `ebl start`,
  `ebl stop`, `ebl build` (the previous bare `ebl [path]` behavior). `main.cpp` is now
  just dispatch; each subcommand lives under `cli/src/commands/`.
- **`ebl setup`**: checks whether Docker is installed and reachable; if not, offers
  (with confirmation) to install it via the official `get.docker.com` convenience
  script, then pulls the runner/orchestrator/web images.
- **`ebl config`**: interactive wizard for the projects folder, Expo access token
  (read with terminal echo disabled), orchestrator/web ports, and Docker Hub
  namespace. Saved to `~/.config/ebl/config.json` (0600); the token and a generated
  orchestrator `MASTER_KEY` are AES-256-GCM-encrypted using a machine-local key at
  `~/.config/ebl/machine.key` (0600, generated on first use) — new `crypto.*`/
  `base64.*`/`config_store.*` modules.
- **`ebl start`/`ebl stop`**: run the orchestrator + web GUI as Docker containers
  directly via the Engine API (`docker_client.*` gained `pullImage`, `ensureNetwork`,
  `ServiceContainerSpec`/`createServiceContainer`, name-based lookup) — deliberately
  not `docker compose`, so an apt/script-installed user never needs this repo checked
  out. Polls both services' health endpoints (new `httpGetTcp` in `http_client.*`)
  and reports online/not-responding for each.
- **Runtime-configurable web image**: `expo-builder-gui`'s orchestrator URL used to be
  baked in at Docker build time (`NEXT_PUBLIC_ORCHESTRATOR_URL` ARG), which can't work
  for a published image used by people on different ports. Now the build bakes in a
  literal placeholder (`http://__EBL_ORCHESTRATOR_URL__`) and a new
  `docker-entrypoint.sh` substitutes the real value from `ORCHESTRATOR_URL` into the
  compiled bundle at container *start*. `docker-compose.yml`'s `web` service updated
  to match (env var instead of build arg).
- **`ebl_builds/` versioned build folders**: `build-entrypoint.sh` now writes each
  artifact to `ebl_builds/v<app-version>-build<n>/` inside the project, where `n` is a
  simple per-project counter (`ebl_builds/.build-counter`) — every build gets a
  stable, human-referenceable number regardless of how many times a given app version
  gets rebuilt. `ebl_builds/` is auto-added to the project's `.gitignore` on first
  build. New `@@BUILD_NUMBER:` marker consumed by both the CLI and the orchestrator/
  GUI (`buildNumber` field threaded through `types.ts`, `db.ts`, `manager.ts`,
  `MetricsPanel.tsx`). Previously this was `build-output/` with a timestamp-only name.
- **Docker Hub images**: all three images (`runner`, `orchestrator`, `web`) now build
  under a configurable namespace (default placeholder `ebllocal` — set your own via
  `ebl config` or `DOCKERHUB_NAMESPACE`), matching between `docker-compose.yml`,
  `cli/src/config_store.hpp`'s defaults, and the new `scripts/publish-images.sh`
  (build + optional `--push`, refuses to push under the placeholder namespace). `ebl
  build`/`ebl setup`/`ebl start` all prefer pulling from the registry, falling back to
  a local build only for the runner image (orchestrator/web have no local-build
  fallback — they're meant to be pre-published).
- **Signed `.deb` release pipeline**: `cli/CMakeLists.txt` gained CPack DEB packaging
  (dependencies auto-detected via `dpkg-shlibdeps`, not hand-pinned — verified this
  correctly picks up `libcurl4t64`/`libssl3t64` on this Ubuntu version rather than the
  older `libcurl4`/`libssl3` names). New `.github/workflows/release.yml`, triggered on
  `v*` tags: builds, packages, GPG-signs via `dpkg-sig` (skips signing gracefully if
  `GPG_PRIVATE_KEY`/`GPG_KEY_ID` secrets aren't set), and publishes a GitHub Release
  with the `.deb`, a plain tarball (for `install.sh`), and `SHA256SUMS.txt`. New
  `docs/RELEASING.md` documents generating/registering the signing key end to end.
- **One-line installer** (`install.sh`): prefers `apt install ./ebl_*.deb` (resolves
  `libcurl4`/`libssl3` automatically) when `dpkg` is present, else extracts the plain
  tarball into `~/.local` (or `/usr/local` as root) — no package manager required
  either way.
- **Fixed a real, current build break**: `node:lts-alpine` (used by `orchestrator/
  Dockerfile` and `expo-builder-gui/Dockerfile`) now resolves to Node 24, for which
  `better-sqlite3` has no prebuilt binary yet — its from-source `node-gyp` rebuild
  failed fetching headers in this environment. Pinned both to `node:22-alpine`
  (a specific, currently well-supported LTS) instead of the rolling tag.
- Verified end-to-end against the real Docker daemon (not just compiled): built both
  the orchestrator and web images for real, ran `ebl start` against them, confirmed
  both health checks pass, confirmed the `__EBL_ORCHESTRATOR_URL__` placeholder is
  fully substituted in the served bundle, and separately tested `ebl setup`'s graceful
  failure path (pull returns 404 under the unpublished placeholder namespace).

**Files modified:** `cli/src/main.cpp` (rewritten as dispatch), new
`cli/src/commands/{build,setup,config,start}.{hpp,cpp}`, new
`cli/src/{config_store,crypto,base64}.{hpp,cpp}`, `cli/src/docker_client.*`
(pull/network/service-container additions), `cli/src/http_client.*` (`httpGetTcp`),
`cli/CMakeLists.txt` (CPack DEB config, version bump); `docker/runner/
build-entrypoint.sh` (`ebl_builds/` versioning + counter + gitignore); `orchestrator/
src/{types,store/db,build/manager}.ts` (`buildNumber`), `expo-builder-gui/lib/types.ts`
+ `components/MetricsPanel.tsx` (`buildNumber` display); `expo-builder-gui/Dockerfile`
+ new `docker-entrypoint.sh` (runtime URL substitution); `orchestrator/Dockerfile`,
`expo-builder-gui/Dockerfile` (Node 22 pin); `docker-compose.yml`, `.env.example`
(`DOCKERHUB_NAMESPACE`, `ORCHESTRATOR_URL`); new `scripts/publish-images.sh`, new
`.github/workflows/release.yml`, new `docs/RELEASING.md`, new `install.sh`;
`Makefile` (`deb`, `publish-images`, `publish-images-push` targets); `README.md`
(full rewrite around the new CLI-first quick start); `CLAUDE.md`.

## v0.2.2 — Fix: bare `ebl` invocation

**Date:** 2026-07-21
**Type:** Fix

- Running `ebl` with no arguments at all defaulted `path` to `.` and attempted a real
  build of the current directory — if that directory wasn't an Expo project (e.g. the
  developer just typed `ebl` from inside `expo-builder-local/` itself to see what it
  does), this surfaced as a confusing "doesn't look like an Expo project" error
  instead of anything resembling help.
- Fix: a bare `ebl` (argc == 1) now prints usage and exits 0, matching how
  git/docker/kubectl behave with zero arguments. `ebl .` (explicit) and `ebl <path>`
  are unaffected — the default path "." still applies once any argument is given.

**Files modified:** `cli/src/main.cpp`; `orchestrator/package.json`,
`expo-builder-gui/package.json`, `cli/CMakeLists.txt` (version bump).

## v0.2.1 — Fix: CLI build directory

**Date:** 2026-07-21
**Type:** Fix

- `make install-cli` built CMake's output directly in `cli/build/`. On a checkout
  living on a slow or contended filesystem (observed: an `ntfs3`-mounted drive with
  concurrent filesystem operations against overlapping paths), this could make
  configure/build appear to hang indefinitely rather than just being slow — CMake's
  own many-small-file writes (object files, compiler feature-detection tests) hit the
  same contention as `npm install`/`rm -rf` do on such mounts.
- Root cause: no relationship to the CLI's own code — purely a "where do build
  artifacts land" problem for any out-of-tree CMake build.
- Fix: `make install-cli` now builds in `~/.cache/expo-builder-local/cli-build`
  (overridable via `CLI_BUILD_DIR`) instead of inside the repo, so the build always
  lands on whatever filesystem the developer's home directory is on — sidestepping
  the problem entirely rather than trying to fix the underlying filesystem behavior.
  Verified end-to-end after the fix: configure+build+install completed in seconds.

**Files modified:** `Makefile` (`install-cli` target, `CLI_BUILD_DIR` variable);
`orchestrator/package.json`, `expo-builder-gui/package.json`, `cli/CMakeLists.txt`
(version bump).

## v0.2.0 — Standalone CLI (C++)

**Date:** 2026-07-21
**Type:** Feature

- Added `cli/`: a standalone command, `ebl` (short for "expo-local-builder"; `ebl .`)
  that talks to the Docker Engine API directly over `/var/run/docker.sock` — no
  orchestrator/GUI process, and (deliberately) no Node.js runtime at all. Built in
  C++17 with CMake, depending only on libcurl (HTTP-over-unix-socket) and OpenSSL
  (SHA-256); JSON parsing/serialization and the build-context tar writer are small
  hand-written implementations rather than vendored libraries.
- Supports the same artifact/profile/engine/signing options as the GUI, plus
  `--expo-token`/`EXPO_TOKEN` and keystore flags (prefer `EXPO_BUILDER_STORE_PASSWORD`/
  `EXPO_BUILDER_KEY_PASSWORD` env vars over CLI flags for passwords).
- Container output streams straight through to the terminal with a real TTY (so
  Gradle's `--console=rich` progress bar renders exactly as it would locally); a
  parallel, non-destructive line scan picks the `@@ENGINE:`/`@@ARTIFACT:`/`@@ERROR:`
  markers out of the same stream for a build summary (size, duration, version,
  SHA-256) on exit. Attaching to the container's output is a blocking libcurl call
  that only returns once the container exits, so it runs on its own thread while the
  main thread starts/waits on the container — collapsing that onto one thread would
  deadlock (attach would never return control to start the container).
- Auto-builds the runner image on first use if it isn't already present — CMake
  copies `docker/runner/` into the build directory at configure time, and the
  compiled binary locates it at runtime via `/proc/self/exe` (falling back to the
  `cmake --install` layout, or an `EXPO_BUILDER_RUNNER_DIR` override), so it works
  even if only the compiled executable is copied elsewhere.
- Shares the same Gradle/npm cache Docker volumes as GUI-triggered builds (same
  default volume names), so switching between CLI and GUI builds is cheap. On the
  host UID/GID front the CLI is simpler than the orchestrator: running natively (not
  inside a container), `getuid()/getgid()` already are the real host IDs, so there's
  no `HOST_UID`/`HOST_GID` configuration needed for this path.
- CLI builds are intentionally not recorded in the GUI's SQLite build history — the
  two are independent by design (see `README.md`).
- Bumped `orchestrator`, `expo-builder-gui`, and `cli` (via `CMakeLists.txt`'s
  `project(... VERSION ...)`) to v0.2.0 together (all three share one version per
  this project's convention — see `../CLAUDE.md`).

**Files modified:** initial creation of `cli/` (`CMakeLists.txt`, `src/*.{hpp,cpp}`);
`orchestrator/package.json`, `expo-builder-gui/package.json` (version bump);
`Makefile` (`install-cli` target, CMake-based); `README.md` (CLI usage +
build-prerequisites section); `CLAUDE.md` (version management now covers three
packages, not two).

## v0.1.0 — Initial build system

**Date:** 2026-07-21
**Type:** Feature

- Initial implementation of the whole tool: pick any Expo project folder in a web GUI,
  build a signed Android APK/AAB in a disposable Docker container, and watch it happen
  live.
- `docker/runner`: Ubuntu 24.04 + Node LTS + JDK 17 + Android SDK/NDK + `eas-cli` image.
  `build-entrypoint.sh` supports two engines — `expo prebuild` + Gradle (fully local, no
  Expo account) and `eas build --local` (uses the project's own `eas.json` profiles) —
  with an `auto` mode that prefers EAS only when an `EXPO_TOKEN` is supplied.
- Release signing via an uploaded keystore: `patch-android-signing.js` wires a
  `release` signing config into the generated `android/app/build.gradle` for the
  Gradle engine; `write-eas-credentials.js` writes a temporary local `credentials.json`
  + `eas.json` override for the EAS engine. Both clean up after themselves, win or lose.
- `orchestrator`: Fastify + dockerode backend that spawns/supervises build containers,
  streams stdout and `docker stats` over a per-build WebSocket, parses Gradle's
  `--console=rich` live percentage (and our own `@@PHASE`/`@@PROGRESS` markers) into a
  blended progress/ETA, persists history to SQLite, and redacts every value it can find
  in an app's own `.env`/`eas.json` (plus `EXPO_TOKEN` and keystore passwords) from all
  logs before they're stored or streamed.
- `expo-builder-gui`: Next.js 16 dashboard — directory browser with Expo-project
  detection, build config form, a phase-timeline progress view, an xterm.js live log
  panel (so Gradle's carriage-return progress bar renders correctly), CPU/memory/
  network/disk charts (Recharts, validated categorical palette per the dataviz skill),
  a post-build metrics panel (size + delta, duration, version, SHA-256), and a build
  history page with a size-over-time trend.
- Security: keystore passwords AES-256-GCM-encrypted at rest; Docker socket access
  documented as root-equivalent; both services bind to `127.0.0.1` by default.

**Files modified:** initial creation of `docker/runner/`, `orchestrator/`,
`expo-builder-gui/`, `docker-compose.yml`, `.env.example`, `Makefile`, `README.md`.
