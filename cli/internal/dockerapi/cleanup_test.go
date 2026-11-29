package dockerapi

import (
	"context"
	"net/http"
	"testing"
)

func TestRepoOf(t *testing.T) {
	cases := map[string]string{
		"41vi4p/foo:latest":         "41vi4p/foo",
		"41vi4p/foo":                "41vi4p/foo",
		"localhost:5000/foo:1":      "localhost:5000/foo",
		"localhost:5000/foo":        "localhost:5000/foo",
		"41vi4p/foo@sha256:abc:def": "41vi4p/foo",
		"41vi4p/foo:0.28.4":         "41vi4p/foo",
	}
	for in, want := range cases {
		if got := RepoOf(in); got != want {
			t.Errorf("RepoOf(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestListImagesByReposFindsEveryTagAndRemovalWorks(t *testing.T) {
	c := requireDocker(t)
	ctx := context.Background()
	if ok, _ := c.ImageExists(ctx, "alpine:3.20"); !ok {
		t.Skip("alpine:3.20 not cached")
	}
	// Tag the same image under a throwaway repo, two "versions".
	for _, tag := range []string{"1", "2"} {
		st, body, err := c.do(ctx, http.MethodPost, "/images/alpine:3.20/tag?repo=ebl-test-cleanup/img&tag="+tag, nil, nil, defaultTimeout)
		if err != nil || st != 201 {
			t.Fatalf("tagging: %v %d %s", err, st, body)
		}
	}
	defer c.RemoveImage(ctx, "ebl-test-cleanup/img:1")
	defer c.RemoveImage(ctx, "ebl-test-cleanup/img:2")

	imgs, err := c.ListImagesByRepos(ctx, []string{"ebl-test-cleanup/img"})
	if err != nil || len(imgs) != 1 || len(imgs[0].RepoTags) < 2 {
		t.Fatalf("want one image carrying both version tags, got %+v err=%v", imgs, err)
	}
	for _, tag := range []string{"ebl-test-cleanup/img:1", "ebl-test-cleanup/img:2"} {
		if err := c.RemoveImage(ctx, tag); err != nil {
			t.Fatal(err)
		}
	}
	if imgs, _ := c.ListImagesByRepos(ctx, []string{"ebl-test-cleanup/img"}); len(imgs) != 0 {
		t.Errorf("expected none left, got %+v", imgs)
	}
	if err := c.RemoveNetwork(ctx, "ebl-test-no-such-network"); err != nil {
		t.Errorf("removing a missing network should be a no-op: %v", err)
	}
}
