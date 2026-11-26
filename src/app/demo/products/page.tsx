import type { Metadata } from "next";
import { Suspense } from "react";
import { PackageIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { findModule } from "@/config/navigation";
import { getDemo } from "@/lib/data/demo";
import { ProductsView } from "@/app/app/products/products-view";

export const metadata: Metadata = { title: "Products" };

export default function Page() {
  return (
    <>
      <PageHeader title="Products" icon={PackageIcon} description={findModule("products")?.description} />
      <Suspense fallback={<TableSkeleton />}>
        <Section />
      </Suspense>
    </>
  );
}

async function Section() {
  const d = await getDemo();
  return <ProductsView products={d.planning.products} componentCount={counts(d)} currency={d.planning.settings.currency} />;
}

function counts(d: Awaited<ReturnType<typeof getDemo>>) {
  const c: Record<string, number> = {};
  for (const line of d.planning.bom) c[line.parent_id] = (c[line.parent_id] ?? 0) + 1;
  return c;
}
