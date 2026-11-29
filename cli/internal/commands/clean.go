package commands

import (
	"context"
	"fmt"
	"os"

	"github.com/41vi4p/expo-builder-local/cli/internal/color"
	"github.com/41vi4p/expo-builder-local/cli/internal/config"
	"github.com/41vi4p/expo-builder-local/cli/internal/dockerapi"
	"github.com/41vi4p/expo-builder-local/cli/internal/prompt"
)

const cleanUsage = `ebl clean [options]

Removes ebl's own stopped build containers (the disposable per-build containers
` + "`ebl build`" + ` creates, left behind if a build was interrupted or the client
disconnected before cleanup).

With --all, it also frees up everything else ebl left behind:
  - the GUI containers (ebl-web / ebl-orchestrator) and the ebl-network network,
    if ` + "`ebl start --gui`" + ` was ever used (running ones are stopped first)
  - the shared gradle/npm cache volumes
  - every runner/orchestrator/web image, ANY tag - including previous versions
    left over from updates, not just the current :latest
  - optionally (it asks first) dangling untagged images, which is what an old
    image becomes after a newer one is pulled over its tag - these can't be
    proven to be ebl's, so they're only removed on a yes (or with --yes)
and reports how much disk space was reclaimed. The next build/setup just
re-pulls/re-creates whatever it needs, so this is safe, just slower next time.
Build history and keystores kept by the GUI are NOT touched unless you also pass
--include-gui-data.

Options:
      --all                      Also remove GUI containers, cache volumes and
                                  images, not just stopped build containers
      --include-gui-data         With --all: also delete the GUI's data volume
                                  (build history, saved keystores/tokens) -
                                  IRREVERSIBLE, asks for confirmation
  -y, --yes                      Answer yes to this command's own prompts
      --gradle-cache-volume <n>  Gradle cache volume name (default:
                                  expo-builder-local_gradle-cache - must match
                                  what ` + "`ebl build`" + ` used, if you customized it)
      --npm-cache-volume <n>     npm cache volume name (default:
                                  expo-builder-local_npm-cache)
      --docker-socket <path>     Docker socket path (default: /var/run/docker.sock;
                                  ignored on Windows)
  -h, --help                     Show this help
`

// PrintCleanUsage prints `ebl clean`'s help text.
func PrintCleanUsage() { fmt.Print(cleanUsage) }

// RunClean implements `ebl clean [options]`. args are the arguments after
// the "clean" subcommand token. Returns the process exit code.
func RunClean(args []string) int {
	all := false
	includeGUIData := false
	assumeYes := false
	gradleCacheVolume := "expo-builder-local_gradle-cache"
	npmCacheVolume := "expo-builder-local_npm-cache"
	dockerSocket := "/var/run/docker.sock"

	needValue := func(i *int, flagName string) (string, bool) {
		if *i+1 >= len(args) {
			fmt.Fprintln(os.Stderr, color.Red("Missing value for "+flagName))
			return "", false
		}
		*i++
		return args[*i], true
	}

	for i := 0; i < len(args); i++ {
		arg := args[i]
		switch arg {
		case "-h", "--help":
			PrintCleanUsage()
			return 0
		case "--all":
			all = true
		case "--include-gui-data":
			includeGUIData = true
		case "-y", "--yes":
			assumeYes = true
		case "--gradle-cache-volume":
			v, ok := needValue(&i, "--gradle-cache-volume")
			if !ok {
				return 2
			}
			gradleCacheVolume = v
		case "--npm-cache-volume":
			v, ok := needValue(&i, "--npm-cache-volume")
			if !ok {
				return 2
			}
			npmCacheVolume = v
		case "--docker-socket":
			v, ok := needValue(&i, "--docker-socket")
			if !ok {
				return 2
			}
			dockerSocket = v
		default:
			fmt.Fprintln(os.Stderr, color.Red("Unknown option: "+arg))
			return 2
		}
	}
	if includeGUIData && !all {
		fmt.Fprintln(os.Stderr, color.Red("--include-gui-data only makes sense together with --all."))
		return 2
	}

	ctx := context.Background()
	docker := dockerapi.New(dockerSocket)
	if !docker.Ping(ctx) {
		fmt.Fprintln(os.Stderr, color.Red("Docker isn't reachable - is it running?"))
		return 1
	}

	fmt.Println(color.Bold("Removing stopped build containers..."))
	containers, err := docker.ListBuildContainers(ctx)
	if err != nil {
		fmt.Fprintln(os.Stderr, color.Red(err.Error()))
		return 1
	}

	anyRunning := false
	removedContainers := 0
	for _, c := range containers {
		if c.State == "running" {
			anyRunning = true
			continue
		}
		if err := docker.RemoveContainer(ctx, c.ID); err != nil {
			shortID := c.ID
			if len(shortID) > 12 {
				shortID = shortID[:12]
			}
			fmt.Println(color.Yellow("  Could not remove " + shortID + ": " + err.Error()))
		} else {
			removedContainers++
		}
	}
	fmt.Printf("  Removed %d container(s).\n", removedContainers)

	if !all {
		fmt.Println()
		fmt.Println(color.Green("Done.") + " Run with " + color.Cyan("--all") + " to also clear cache volumes and pulled images.")
		return 0
	}

	// Refuse rather than force a live build's cache volume out from under it -
	// Docker's own DELETE /volumes already fails on an in-use volume, but
	// checking here gives a clearer message than surfacing that raw error to
	// the user.
	if anyRunning {
		fmt.Println()
		fmt.Fprintln(os.Stderr, color.Red("A build is currently running - refusing to remove cache volumes/images out from under it. "+
			"Wait for it to finish (or stop it) and re-run `ebl clean --all`."))
		return 1
	}

	cfg, found, err := config.Load()
	if err != nil || !found {
		cfg = config.New()
	}

	// 1. GUI containers + network (stopped/removed before the images they use).
	fmt.Println()
	fmt.Println(color.Bold("Removing GUI containers..."))
	removedGUI := 0
	for _, name := range []string{webContainer, orchestratorContainer} {
		if _, exists, _ := docker.FindContainerIDByName(ctx, name); !exists {
			continue
		}
		if err := docker.RemoveContainerByName(ctx, name); err != nil {
			fmt.Println(color.Yellow("  Could not remove " + name + ": " + err.Error()))
		} else {
			fmt.Printf("  Removed container %q.\n", name)
			removedGUI++
		}
	}
	if removedGUI == 0 {
		fmt.Println("  None found.")
	}
	if err := docker.RemoveNetwork(ctx, serviceNetworkName); err != nil {
		fmt.Println(color.Yellow("  " + err.Error()))
	}

	// 2. Volumes.
	fmt.Println()
	fmt.Println(color.Bold("Removing cache volumes..."))
	volumes := []string{gradleCacheVolume, npmCacheVolume}
	for _, vol := range volumes {
		if err := docker.RemoveVolume(ctx, vol); err != nil {
			fmt.Println(color.Yellow("  " + err.Error()))
		} else {
			fmt.Printf("  Removed volume %q.\n", vol)
		}
	}
	if includeGUIData {
		fmt.Println()
		if assumeYes || prompt.YesNo(color.Yellow("Delete the GUI's data volume \""+orchestratorDataVolume+
			"\" (build history, saved keystores and tokens)? This cannot be undone.")) {
			if err := docker.RemoveVolume(ctx, orchestratorDataVolume); err != nil {
				fmt.Println(color.Yellow("  " + err.Error()))
			} else {
				fmt.Printf("  Removed volume %q.\n", orchestratorDataVolume)
			}
		} else {
			fmt.Println(color.Dim("  Kept the GUI data volume."))
		}
	}

	// 3. Images - every tag of ebl's three repositories (previous versions
	// included), found by repository name rather than by the single current tag.
	fmt.Println()
	fmt.Println(color.Bold("Removing ebl images (all versions)..."))
	repos := []string{
		dockerapi.RepoOf(cfg.RunnerImage()),
		dockerapi.RepoOf(cfg.OrchestratorImage()),
		dockerapi.RepoOf(cfg.WebImage()),
	}
	var freed int64
	images, err := docker.ListImagesByRepos(ctx, repos)
	if err != nil {
		fmt.Println(color.Yellow("  " + err.Error()))
	}
	for _, img := range images {
		ok := true
		for _, tag := range img.RepoTags {
			if !isEblRepo(repos, tag) {
				continue // a tag from some other repo sharing this image - leave it
			}
			if err := docker.RemoveImage(ctx, tag); err != nil {
				fmt.Println(color.Yellow("  " + err.Error()))
				ok = false
			} else {
				fmt.Printf("  Removed image %q.\n", tag)
			}
		}
		if ok {
			freed += img.Size
		}
	}
	if len(images) == 0 {
		fmt.Println("  None found.")
	}

	// 4. Dangling images: the orphaned previous version of a re-pulled tag.
	dangling, err := docker.ListDanglingImages(ctx)
	if err == nil && len(dangling) > 0 {
		var size int64
		for _, d := range dangling {
			size += d.Size
		}
		fmt.Println()
		fmt.Printf("Found %d dangling (untagged) image(s), %s - usually previous versions of images that were\n"+
			"updated, but Docker can't tell whether they came from ebl.\n", len(dangling), humanSize(size))
		if assumeYes || prompt.YesNo("Remove them too?") {
			removed := 0
			for _, d := range dangling {
				if err := docker.RemoveImageByID(ctx, d.ID); err != nil {
					fmt.Println(color.Yellow("  " + err.Error()))
					continue
				}
				removed++
				freed += d.Size
			}
			fmt.Printf("  Removed %d dangling image(s).\n", removed)
		} else {
			fmt.Println(color.Dim("  Skipped. (`docker image prune` does the same later.)"))
		}
	}

	fmt.Println()
	fmt.Println(color.Green(color.Bold("Done.")) + " Reclaimed roughly " + color.Bold(humanSize(freed)) +
		" from images (image sizes are upper bounds - layers shared with other images stay) plus the removed volumes' contents. " +
		"The next `ebl build`/`ebl setup` will re-pull/re-create whatever it needs.")
	return 0
}

func isEblRepo(repos []string, tag string) bool {
	r := dockerapi.RepoOf(tag)
	for _, x := range repos {
		if x == r {
			return true
		}
	}
	return false
}

func humanSize(b int64) string {
	const unit = 1024
	if b < unit {
		return fmt.Sprintf("%d B", b)
	}
	div, exp := int64(unit), 0
	for n := b / unit; n >= unit; n /= unit {
		div *= unit
		exp++
	}
	return fmt.Sprintf("%.1f %ciB", float64(b)/float64(div), "KMGTPE"[exp])
}
