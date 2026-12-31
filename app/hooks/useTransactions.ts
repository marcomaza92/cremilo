"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { createClient } from "@/utils/supabase/client";
import { ItemFormData } from "@/app/components/ItemForm";
import {
  ENTRY_COLUMNS,
  EntryRow,
  Section,
  createEntry,
  deleteEntry,
  toRow,
  updateEntry,
} from "@/utils/entries/entries";

type FormMode = { type: "add" } | { type: "edit"; id: string } | null;

export function useTransactions(section: Section) {
  const [rows, setRows] = useState<EntryRow[]>([]);
  const [formMode, setFormMode] = useState<FormMode>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Apart from `error`: only a load that succeeds makes this one untrue.
  const [loadError, setLoadError] = useState<string | null>(null);
  // Rows stay on screen until the database confirms a delete; do not act on them again.
  const deleting = useRef(new Set<string>());

  const supabase = createClient();

  const load = useCallback(async () => {
    setLoading(true);
    const failed = `Could not load your ${section} entries. Check your connection and try again.`;
    try {
      const { data, error } = await supabase
        .from("transactions")
        .select(ENTRY_COLUMNS)
        .eq("section", section)
        .order("created_at", { ascending: true });

      if (error || !data) {
        setLoadError(failed);
      } else {
        setRows(data.map(toRow));
        setLoadError(null);
      }
    } catch {
      setLoadError(failed);
    }
    setLoading(false);
  }, [section]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void load();
  }, [load]);

  function openAdd() {
    setError(null);
    setFormMode({ type: "add" });
  }

  function openEdit(id: string) {
    if (deleting.current.has(id)) return;
    setError(null);
    setFormMode({ type: "edit", id });
  }

  async function remove(id: string) {
    if (deleting.current.has(id)) return;
    deleting.current.add(id);
    const name = rows.find((r) => r.id === id)?.name;
    setError(null);
    if (await deleteEntry(supabase, id)) {
      setRows((prev) => prev.filter((r) => r.id !== id));
    } else {
      setError(`Could not delete "${name}". Check your connection and try again.`);
    }
    deleting.current.delete(id);
  }

  async function save(data: ItemFormData) {
    const submitted = formMode;
    if (!submitted) return;
    setError(null);

    const saved =
      submitted.type === "edit"
        ? await updateEntry(supabase, submitted.id, data)
        : await createEntry(supabase, section, data);

    if (!saved) {
      setError(`Could not save "${data.name}". Check your connection and try again.`);
      return;
    }

    setRows((prev) =>
      submitted.type === "edit"
        ? prev.map((r) => (r.id === saved.id ? saved : r))
        : [...prev, saved]
    );
    // Leave a form that was opened while this one was saving.
    setFormMode((current) => (current === submitted ? null : current));
  }

  function cancel() {
    setError(null);
    setFormMode(null);
  }

  const editItem =
    formMode?.type === "edit"
      ? rows.find((r) => r.id === formMode.id)
      : undefined;

  return {
    rows,
    loading,
    error,
    loadError,
    formMode,
    editItem,
    openAdd,
    openEdit,
    // Neither rejects: a write that fails is reported through `error`.
    remove: (id: string) => void remove(id),
    save: (data: ItemFormData) => void save(data),
    cancel,
  };
}
