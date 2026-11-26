import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string | null;
  company: string | null;
};

/**
 * Data Access Layer: the one place that decides who the current user is.
 * getClaims() verifies the session token, so the result can be trusted.
 * Wrapped in React cache() so it runs at most once per request.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;

  const metadata = (claims.user_metadata ?? {}) as Record<string, unknown>;
  const fromMetadata = (key: string) =>
    typeof metadata[key] === "string" && metadata[key] ? (metadata[key] as string) : null;

  // The profile row is the source of truth once the database is set up;
  // sign-up metadata is the fallback.
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, company")
    .eq("id", claims.sub)
    .maybeSingle();

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : "",
    fullName: profile?.full_name ?? fromMetadata("full_name"),
    company: profile?.company ?? fromMetadata("company"),
  };
});

/** Use in pages and Server Actions that must have a signed-in user. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
