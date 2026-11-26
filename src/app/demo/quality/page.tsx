import type { Metadata } from "next";
import { Suspense } from "react";
import { ShieldCheckIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { findModule } from "@/config/navigation";
import { getDemo } from "@/lib/data/demo";
import { QualityView } from "@/app/app/quality/quality-view";

export const metadata: Metadata = { title: "Quality" };

export default function Page() {
  return (
    <>
      <PageHeader title="Quality" icon={ShieldCheckIcon} description={findModule("quality")?.description} />
      <Suspense fallback={<TableSkeleton />}>
        <Section />
      </Suspense>
    </>
  );
}

async function Section() {
  const d = await getDemo();
  return <QualityView products={d.products} orders={d.orders} batches={d.batches} routings={d.planning.routings} />;
}
