import type { Metadata } from "next";
import { Suspense } from "react";
import { NetworkIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { getBomItems, getProducts, getSettings } from "@/lib/data/master-data";
import { BomView } from "./bom-view";

export const metadata: Metadata = { title: "Bill of Materials" };

export default function BomPage() {
  return (
    <>
      <PageHeader
        title="Bill of Materials"
        icon={NetworkIcon}
        description="Which components, and how many of each, go into one unit of a product. MRP uses this structure to turn product plans into component requirements."
      />
      <Suspense fallback={<TableSkeleton />}>
        <BomSection />
      </Suspense>
    </>
  );
}

async function BomSection() {
  const [products, bom, settings] = await Promise.all([getProducts(), getBomItems(), getSettings()]);
  return <BomView products={products} bom={bom} currency={settings.currency} />;
}
