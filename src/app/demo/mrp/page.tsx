import type { Metadata } from "next";
import { Suspense } from "react";
import { BoxesIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { findModule } from "@/config/navigation";
import { getDemo } from "@/lib/data/demo";
import { MrpView } from "@/app/app/mrp/mrp-view";

export const metadata: Metadata = { title: "MRP Explosion" };

export default function Page() {
  return (
    <>
      <PageHeader title="MRP Explosion" icon={BoxesIcon} description={findModule("mrp")?.description} />
      <Suspense fallback={<TableSkeleton />}>
        <Section />
      </Suspense>
    </>
  );
}

async function Section() {
  const d = await getDemo();
  return <MrpView data={d.planning} />;
}
