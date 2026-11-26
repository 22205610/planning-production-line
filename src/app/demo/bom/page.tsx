import type { Metadata } from "next";
import { Suspense } from "react";
import { NetworkIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { findModule } from "@/config/navigation";
import { getDemo } from "@/lib/data/demo";
import { BomView } from "@/app/app/bom/bom-view";

export const metadata: Metadata = { title: "Bill of Materials" };

export default function Page() {
  return (
    <>
      <PageHeader title="Bill of Materials" icon={NetworkIcon} description={findModule("bom")?.description} />
      <Suspense fallback={<TableSkeleton />}>
        <Section />
      </Suspense>
    </>
  );
}

async function Section() {
  const d = await getDemo();
  return <BomView products={d.planning.products} bom={d.planning.bom} currency={d.planning.settings.currency} />;
}
