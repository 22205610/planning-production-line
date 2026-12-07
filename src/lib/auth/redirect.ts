const BASE = "https://lineplan.invalid";

/**
 * Returns a safe in-app path to redirect to after sign-in, or `fallback`.
 *
 * The value is resolved with the same URL parser browsers use and accepted only if it stays
 * on this site. This blocks open-redirect tricks such as ?next=https://evil.example,
 * ?next=//evil.example, ?next=/\evil.example and hidden tab or newline characters
 * (/%09/evil.example), which browsers strip so the path becomes //evil.example.
 */
export function safeNextPath(next: string | null | undefined, fallback = "/app"): string {
  if (!next || !next.startsWith("/")) return fallback;
  // Control characters and backslashes never appear in our own paths.
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return fallback;
  let url: URL;
  try {
    url = new URL(next, BASE);
  } catch {
    return fallback;
  }
  if (url.origin !== BASE) return fallback;
  const path = `${url.pathname}${url.search}${url.hash}`;
  return path.startsWith("//") ? fallback : path;
}
