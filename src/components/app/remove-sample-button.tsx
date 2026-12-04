"use client";

import { Trash2Icon } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/data/confirm-dialog";
import { Button } from "@/components/ui/button";
import { removeSampleData } from "@/lib/actions/master-data";

export function RemoveSampleButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" className="h-9" onClick={() => setOpen(true)}>
        <Trash2Icon /> Remove sample data
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Remove the sample factory?"
        description="This deletes the 9 sample products, their bill of materials, demand, routings, orders and stock movements, and the sample work stations. Anything you added yourself stays. You can load the sample again at any time."
        confirmLabel="Remove sample data"
        onConfirm={removeSampleData}
      />
    </>
  );
}
