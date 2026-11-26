import type { Metadata } from "next";
import { Suspense } from "react";
import { PackageIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { getBomItems, getProducts, getSettings } from "@/lib/data/master-data";
import { ProductsView } from "./products-view";

export const metadata: Metadata = { title: "Products" };

export default function ProductsPage() {
  return (
    <>
      <PageHeader
        title="Products"
        icon={PackageIcon}
        description="Finished goods, components and raw materials with the costs and planning parameters every method uses."
      />
      <Suspense fallback={<TableSkeleton />}>
        <ProductsSection />
      </Suspense>
    </>
  );
}

async function ProductsSection() {
  const [products, bom, settings] = await Promise.all([getProducts(), getBomItems(), getSettings()]);
  const componentCount: Record<string, number> = {};
  for (const line of bom) componentCount[line.parent_id] = (componentCount[line.parent_id] ?? 0) + 1;
  return <ProductsView products={products} componentCount={componentCount} currency={settings.currency} />;
}
