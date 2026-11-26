/**
 * Returns a safe in-app path to redirect to after sign-in.
 * Only relative paths inside this site are allowed, which blocks
 * open-redirect attacks such as ?next=https://evil.example or ?next=//evil.example.
 */
export function safeNextPath(next: string | null | undefined, fallback = "/app"): string {
  if (!next) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
