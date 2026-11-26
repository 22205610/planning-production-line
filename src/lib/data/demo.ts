import "server-only";
import { connection } from "next/server";
import { buildDemoWorkspace, type DemoWorkspace } from "@/lib/demo-data";

/** Builds the demo workspace for today's date (request-time, no database access). */
export async function getDemo(): Promise<DemoWorkspace> {
  await connection();
  return buildDemoWorkspace(new Date());
}
