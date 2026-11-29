package dockerapi

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
)

// ImageInfo is the subset of /images/json that `ebl clean` needs.
type ImageInfo struct {
	ID       string   `json:"Id"`
	RepoTags []string `json:"RepoTags"`
	Size     int64    `json:"Size"`
}

// RepoOf strips the tag/digest from an image reference:
// "41vi4p/foo:latest" -> "41vi4p/foo", "localhost:5000/foo:1" -> "localhost:5000/foo".
func RepoOf(ref string) string {
	if at := strings.Index(ref, "@"); at >= 0 {
		ref = ref[:at]
	}
	if colon := strings.LastIndex(ref, ":"); colon > strings.LastIndex(ref, "/") {
		ref = ref[:colon]
	}
	return ref
}

func (c *Client) listImages(ctx context.Context, filters map[string][]string) ([]ImageInfo, error) {
	path := "/images/json"
	if filters != nil {
		f, _ := json.Marshal(filters)
		path += "?filters=" + urlEncode(string(f))
	}
	status, body, err := c.do(ctx, http.MethodGet, path, nil, nil, defaultTimeout)
	if err != nil {
		return nil, err
	}
	if status != 200 {
		return nil, fmt.Errorf("failed to list Docker images (HTTP %d): %s", status, body)
	}
	var images []ImageInfo
	if err := json.Unmarshal(body, &images); err != nil {
		return nil, err
	}
	return images, nil
}

// ListImagesByRepos returns every local image (any tag - i.e. including
// previous versions, not just :latest) that carries at least one tag in one of
// the given repositories.
func (c *Client) ListImagesByRepos(ctx context.Context, repos []string) ([]ImageInfo, error) {
	all, err := c.listImages(ctx, nil)
	if err != nil {
		return nil, err
	}
	want := map[string]bool{}
	for _, r := range repos {
		want[r] = true
	}
	var out []ImageInfo
	for _, img := range all {
		for _, t := range img.RepoTags {
			if want[RepoOf(t)] {
				out = append(out, img)
				break
			}
		}
	}
	return out, nil
}

// ListDanglingImages returns untagged, unreferenced images - typically the
// previous version of an image whose tag was just re-pulled.
func (c *Client) ListDanglingImages(ctx context.Context) ([]ImageInfo, error) {
	return c.listImages(ctx, map[string][]string{"dangling": {"true"}})
}

// RemoveImageByID deletes an image by id (not forced: an image still used by a
// container is reported as an error rather than ripped out). 404 is a no-op.
func (c *Client) RemoveImageByID(ctx context.Context, id string) error {
	status, body, err := c.do(ctx, http.MethodDelete, "/images/"+urlEncode(id), nil, nil, defaultTimeout)
	if err != nil {
		return err
	}
	if status != 200 && status != 404 {
		return fmt.Errorf("failed to remove image %s (HTTP %d): %s", id, status, dockerErrorMessage(body, string(body)))
	}
	return nil
}

// RemoveNetwork deletes a network by name; a no-op if it doesn't exist.
func (c *Client) RemoveNetwork(ctx context.Context, name string) error {
	status, body, err := c.do(ctx, http.MethodDelete, "/networks/"+urlEncode(name), nil, nil, defaultTimeout)
	if err != nil {
		return err
	}
	if status != 204 && status != 404 {
		return fmt.Errorf("failed to remove network %q (HTTP %d): %s", name, status, dockerErrorMessage(body, string(body)))
	}
	return nil
}

// ImageID returns the local image id behind a tag ("" if not present).
func (c *Client) ImageID(ctx context.Context, tag string) string {
	imgs, err := c.listImages(ctx, map[string][]string{"reference": {tag}})
	if err != nil || len(imgs) == 0 {
		return ""
	}
	return imgs[0].ID
}
