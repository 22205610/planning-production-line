import { getCurrentUser } from "@/lib/auth/dal";
import { UserMenuClient } from "./user-menu-client";

/** Reads the session, so it must render inside a <Suspense> boundary. */
export async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) return null;
  return <UserMenuClient name={user.fullName} email={user.email} company={user.company} />;
}
