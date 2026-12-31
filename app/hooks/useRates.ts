"use client";

import { useState, useEffect, useCallback } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/client";

export interface Rate {
  id: string;
  name: string;
  value: number;
}

const LOAD_FAILED = "No se pudieron cargar las tasas. Revisá tu conexión e intentá de nuevo.";

/** The stored rate, or null when the database did not confirm the write. */
async function insertRate(db: SupabaseClient, name: string, value: number): Promise<Rate | null> {
  try {
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) return null;
    const { data, error } = await db
      .from("rates")
      .insert({ user_id: user.id, name, value })
      .select("id, name, value")
      .single();
    return error ? null : (data as Rate);
  } catch {
    return null;
  }
}

/** True only when the database confirms that it removed the rate. */
async function deleteRate(db: SupabaseClient, id: string): Promise<boolean> {
  try {
    const { data, error } = await db.from("rates").delete().eq("id", id).select("id");
    return !error && data.length === 1;
  } catch {
    return false;
  }
}

export function useRates() {
  const [rates, setRates] = useState<Rate[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Apart from `error`: only a load that succeeds makes this one untrue.
  const [loadError, setLoadError] = useState<string | null>(null);
  // Hidden, not taken out, so that one that could not be deleted is still in its place.
  const [removing, setRemoving] = useState<string[]>([]);

  const supabase = createClient();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("rates")
        .select("id, name, value")
        .order("name", { ascending: true });

      if (error || !data) {
        setLoadError(LOAD_FAILED);
      } else {
        setRates(data as Rate[]);
        setLoadError(null);
      }
    } catch {
      setLoadError(LOAD_FAILED);
    }
    setLoading(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void load();
  }, [load]);

  /** True when the rate was saved. The form stays open when it was not. */
  async function add(name: string, value: number): Promise<boolean> {
    setError(null);
    const created = await insertRate(supabase, name, value);
    if (!created) {
      setError(`No se pudo guardar "${name}". Revisá tu conexión e intentá de nuevo.`);
      return false;
    }
    setRates((prev) => [...prev, created]);
    setAdding(false);
    return true;
  }

  async function remove(id: string) {
    const rate = rates.find((r) => r.id === id);
    if (!rate) return;
    setError(null);
    setRemoving((prev) => [...prev, id]);
    if (await deleteRate(supabase, id)) {
      setRates((prev) => prev.filter((r) => r.id !== id));
    } else {
      setError(`No se pudo eliminar "${rate.name}". Revisá tu conexión e intentá de nuevo.`);
    }
    setRemoving((prev) => prev.filter((other) => other !== id));
  }

  return {
    rates: rates.filter((r) => !removing.includes(r.id)),
    loading,
    adding,
    setAdding,
    error,
    loadError,
    clearError: () => setError(null),
    add,
    // Does not reject: a delete that fails is reported through `error`.
    remove: (id: string) => void remove(id),
  };
}
