package commands

import "testing"

func TestCleanHelpReturnsZero(t *testing.T) {
	silenceOutput(t)
	if code := RunClean([]string{"--help"}); code != 0 {
		t.Errorf("code = %d, want 0", code)
	}
}

func TestCleanRejectsUnknownOption(t *testing.T) {
	silenceOutput(t)
	if code := RunClean([]string{"--bogus"}); code != 2 {
		t.Errorf("code = %d, want 2", code)
	}
}

func TestCleanIncludeGUIDataRequiresAll(t *testing.T) {
	silenceOutput(t)
	if code := RunClean([]string{"--include-gui-data"}); code != 2 {
		t.Errorf("code = %d, want 2", code)
	}
}

func TestHumanSize(t *testing.T) {
	cases := map[int64]string{0: "0 B", 1023: "1023 B", 1024: "1.0 KiB", 5 * 1024 * 1024: "5.0 MiB", 3 << 30: "3.0 GiB"}
	for in, want := range cases {
		if got := humanSize(in); got != want {
			t.Errorf("humanSize(%d) = %q, want %q", in, got, want)
		}
	}
}

func TestIsEblRepo(t *testing.T) {
	repos := []string{"41vi4p/expo-builder-local-web"}
	if !isEblRepo(repos, "41vi4p/expo-builder-local-web:0.1.0") {
		t.Error("old-version tag of an ebl repo should match")
	}
	if isEblRepo(repos, "alpine:3.20") {
		t.Error("unrelated image must not match")
	}
}
