import type { IncomingMessage } from 'node:http';
import { config } from '../config';

/**
 * Cheap, dependency-free request guard for a loopback-only API that has no login:
 *  - the Host header must be one we expect (defeats DNS rebinding), and
 *  - a browser-supplied Origin header must be an allowed GUI origin (defeats cross-site
 *    requests, including CORS-"simple" ones such as a multipart POST that never get a
 *    preflight, and WebSocket upgrades, which CORS does not cover at all).
 * Requests with no Origin (curl, the CLI, local tools) are not browser cross-site
 * requests and are allowed; this is not authentication.
 */
export function hostAllowed(hostHeader: string | undefined): boolean {
  if (!hostHeader) return false;
  const h = hostHeader.toLowerCase();
  // [::1]:4001 -> [::1]; localhost:4001 -> localhost
  const name = h.startsWith('[') ? h.slice(0, h.indexOf(']') + 1) : h.split(':')[0];
  return config.allowedHosts.includes(name);
}

export function originAllowed(origin: string | undefined): boolean {
  if (!origin) return true;
  if (config.corsOrigins.includes('*')) return true;
  return config.corsOrigins.includes(origin);
}

/** Returns a reason string if the request must be refused, else null. */
export function refuseReason(req: Pick<IncomingMessage, 'headers'>): string | null {
  if (!hostAllowed(req.headers.host)) return 'Host not allowed';
  const origin = req.headers.origin;
  if (typeof origin === 'string' && !originAllowed(origin)) return 'Origin not allowed';
  return null;
}
