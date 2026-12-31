"use client";

import { useState } from "react";
import DataTable from "@/app/components/DataTable/DataTable";
import ItemForm from "@/app/components/ItemForm";

// Nothing is stored for this section yet, so it has no rows and ADD ITEM saves nothing.
export default function ExpensesSection() {
  const [adding, setAdding] = useState(false);
  const close = () => setAdding(false);

  return (
    <>
      <DataTable
        title="Gastos del mes"
        rows={[]}
        onAdd={() => setAdding(true)}
        onEdit={() => {}}
        onDelete={() => {}}
      />

      {adding && <ItemForm globalRate={1200} onSave={close} onCancel={close} />}
    </>
  );
}
