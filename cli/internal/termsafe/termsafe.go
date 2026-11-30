// Package termsafe makes untrusted text safe to print to a user's terminal.
//
// Everything a build container prints (npm lifecycle scripts, Gradle plugins, a
// project's package.json/eas.json values) is controlled by the project being built.
// Raw terminal escape sequences in it can overwrite the clipboard (OSC 52), retitle the
// window, or repaint the screen to spoof our own output, so it must be stripped before
// it reaches the host terminal.
package termsafe

import (
	"strings"
	"unicode/utf8"
)

// Strip removes every escape sequence and control character, leaving plain text
// (tabs are kept). Newlines are dropped too: callers pass single lines.
func Strip(s string) string { return sanitize(s, false) }

// KeepColor is like Strip but preserves SGR colour/style sequences (ESC [ digits;digits m),
// which are harmless, so build tools' coloured output still looks right.
func KeepColor(s string) string { return sanitize(s, true) }

func sanitize(s string, keepSGR bool) string {
	var out strings.Builder
	out.Grow(len(s))
	for i := 0; i < len(s); {
		c := s[i]
		if c == 0x1b {
			i = skipEscape(s, i, keepSGR, &out)
			continue
		}
		r, size := utf8.DecodeRuneInString(s[i:])
		i += size
		switch {
		case r == utf8.RuneError && size <= 1:
			// invalid byte: drop (a lone 0x9b is a C1 CSI introducer on some terminals)
		case r == '\t':
			out.WriteRune(r)
		case r < 0x20 || r == 0x7f || (r >= 0x80 && r <= 0x9f):
			// C0, DEL and C1 controls (C1 includes the 8-bit CSI/OSC introducers)
		default:
			out.WriteRune(r)
		}
	}
	return out.String()
}

// skipEscape consumes the escape sequence starting at s[i] (an ESC byte) and returns the
// index after it, writing it to out only if it is a pure SGR sequence and keepSGR is set.
func skipEscape(s string, i int, keepSGR bool, out *strings.Builder) int {
	if i+1 >= len(s) {
		return len(s)
	}
	switch s[i+1] {
	case '[': // CSI: parameters, intermediates, one final byte 0x40-0x7e
		j := i + 2
		for j < len(s) && s[j] >= 0x20 && s[j] <= 0x3f {
			j++
		}
		if j >= len(s) {
			return len(s)
		}
		if s[j] >= 0x40 && s[j] <= 0x7e {
			if keepSGR && s[j] == 'm' && onlySGRParams(s[i+2:j]) {
				out.WriteString(s[i : j+1])
			}
			return j + 1
		}
		return j // malformed: drop what we consumed, resume at the offending byte
	case ']', 'P', 'X', '^', '_': // OSC / DCS / SOS / PM / APC: runs to BEL or ST (ESC \)
		j := i + 2
		for j < len(s) {
			if s[j] == 0x07 {
				return j + 1
			}
			if s[j] == 0x1b && j+1 < len(s) && s[j+1] == '\\' {
				return j + 2
			}
			j++
		}
		return len(s)
	default: // two-byte escape (ESC c, ESC =, ...)
		return i + 2
	}
}

func onlySGRParams(p string) bool {
	for i := 0; i < len(p); i++ {
		if !(p[i] >= '0' && p[i] <= '9') && p[i] != ';' && p[i] != ':' {
			return false
		}
	}
	return true
}
