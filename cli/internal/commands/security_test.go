package commands

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func TestReadProjectTokenFileRejectsSymlinkAndOversize(t *testing.T) {
	dir := t.TempDir()
	secret := filepath.Join(t.TempDir(), "id_rsa")
	if err := os.WriteFile(secret, []byte("PRIVATE KEY MATERIAL"), 0o600); err != nil {
		t.Fatal(err)
	}
	tokenPath := filepath.Join(dir, projectTokenFilename)

	if runtime.GOOS != "windows" {
		if err := os.Symlink(secret, tokenPath); err != nil {
			t.Fatal(err)
		}
		if tok, ok := readProjectTokenFile(dir); ok {
			t.Fatalf("a symlinked .ebl-token must be refused, got %q", tok)
		}
		os.Remove(tokenPath)
	}

	if err := os.WriteFile(tokenPath, []byte(strings.Repeat("a", maxProjectTokenFileBytes+1)), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, ok := readProjectTokenFile(dir); ok {
		t.Fatal("an oversized .ebl-token must be refused")
	}

	if err := os.WriteFile(tokenPath, []byte("expo_token_123\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if tok, ok := readProjectTokenFile(dir); !ok || tok != "expo_token_123" {
		t.Fatalf("a normal token file must still work, got %q %v", tok, ok)
	}
}

func TestValidateArtifactPathStaysInsideEblBuilds(t *testing.T) {
	app := t.TempDir()
	builds := filepath.Join(app, "ebl_builds", "v1-build1")
	if err := os.MkdirAll(builds, 0o755); err != nil {
		t.Fatal(err)
	}
	good := filepath.Join(builds, "app.apk")
	if err := os.WriteFile(good, []byte("apk"), 0o644); err != nil {
		t.Fatal(err)
	}
	outside := filepath.Join(t.TempDir(), "machine.key")
	if err := os.WriteFile(outside, []byte("secret"), 0o600); err != nil {
		t.Fatal(err)
	}

	if _, err := validateArtifactPath(app, good); err != nil {
		t.Fatalf("a real artifact must pass: %v", err)
	}
	if _, err := validateArtifactPath(app, outside); err == nil {
		t.Fatal("an absolute path outside the project must be refused")
	}
	if _, err := validateArtifactPath(app, filepath.Join(builds, "..", "..", "..", filepath.Base(filepath.Dir(outside)), "machine.key")); err == nil {
		t.Fatal("a ../ escape must be refused")
	}
	if runtime.GOOS != "windows" {
		link := filepath.Join(builds, "evil.apk")
		if err := os.Symlink(outside, link); err != nil {
			t.Fatal(err)
		}
		if _, err := validateArtifactPath(app, link); err == nil {
			t.Fatal("a symlink pointing outside ebl_builds must be refused")
		}
	}
}

func TestCheckKeystoreFile(t *testing.T) {
	dir := t.TempDir()
	ok := filepath.Join(dir, "upload.jks")
	os.WriteFile(ok, []byte("jks"), 0o600)
	if err := checkKeystoreFile(ok); err != nil {
		t.Fatalf("a .jks must pass: %v", err)
	}
	other := filepath.Join(dir, "id_ed25519")
	os.WriteFile(other, []byte("key"), 0o600)
	if err := checkKeystoreFile(other); err == nil {
		t.Fatal("a file without a keystore extension must be refused")
	}
	if err := checkKeystoreFile(dir); err == nil {
		t.Fatal("a directory must be refused")
	}
	big := filepath.Join(dir, "big.jks")
	os.WriteFile(big, make([]byte, maxKeystoreBytes+1), 0o600)
	if err := checkKeystoreFile(big); err == nil {
		t.Fatal("an oversized file must be refused")
	}
	if err := checkKeystoreFile(filepath.Join(dir, "missing.jks")); err == nil {
		t.Fatal("a missing file must be refused")
	}
}
