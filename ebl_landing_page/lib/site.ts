/** Public origin of this deployment, resolved at build time on Vercel (placeholder elsewhere). */
export function siteOrigin(): string {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.NEXT_PUBLIC_SITE_URL;
  if (!host) return "https://YOUR-EBL-SITE";
  return host.startsWith("http") ? host : `https://${host}`;
}
