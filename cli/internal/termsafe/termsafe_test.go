package termsafe

import "testing"

func TestStripRemovesEveryEscapeAndControl(t *testing.T) {
	cases := map[string]string{
		"plain":                       "plain",
		"tab\there":                   "tab\there",
		"\x1b]52;c;aGk=\x07after":     "after",    // OSC 52 clipboard write, BEL terminated
		"\x1b]0;title\x1b\\after":     "after",    // OSC window title, ST terminated
		"a\x1b[2Jb\x1b[1;1Hc":         "abc",      // erase + cursor movement
		"\x1b[31mred\x1b[0m":          "red",      // colour dropped by Strip
		"x\x9b31my":                   "x31my",    // 8-bit (raw byte) CSI dropped
		"x\u009b31my":                 "x31my",    // C1 as UTF-8 dropped
		"a\x00b\x07c\x7fd":            "abcd",     // NUL, BEL, DEL
		"\x1bPdevice-control\x1b\\ok": "ok",       // DCS
		"trailing\x1b":                "trailing", // lone ESC at the end
		"\x1b]52;c;never-terminated":  "",         // unterminated OSC swallowed
		"unicode ✓ ok":                "unicode ✓ ok",
	}
	for in, want := range cases {
		if got := Strip(in); got != want {
			t.Errorf("Strip(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestKeepColorKeepsOnlySGR(t *testing.T) {
	if got := KeepColor("\x1b[31mred\x1b[0m"); got != "\x1b[31mred\x1b[0m" {
		t.Errorf("SGR should be kept, got %q", got)
	}
	if got := KeepColor("\x1b[1;32mok\x1b[0m\x1b]52;c;aGk=\x07\x1b[2J"); got != "\x1b[1;32mok\x1b[0m" {
		t.Errorf("only SGR should survive, got %q", got)
	}
	if got := KeepColor("\x1b[?1049h\x1b[3Aup"); got != "up" {
		t.Errorf("private-mode and cursor sequences must go, got %q", got)
	}
}
