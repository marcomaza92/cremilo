"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/client";

export interface UserConfig {
  date_format: string;
  number_format: string;
  global_currency: string;
  global_rate_id: string | null;
}

const DEFAULTS: UserConfig = {
  date_format: "DD/MM/YYYY",
  // DB default is 'dot-comma'; we normalise it to our encoding on read
  number_format: "comma-prefix",
  global_currency: "ARS",
  global_rate_id: null,
};

// DB stores legacy 'dot-comma' / 'comma-dot'; our UI uses '<decimal>-<position>'.
// Map old values on the way in; write new format on the way out.
function normaliseFmt(raw: string): string {
  if (raw === "dot-comma") return "comma-prefix";
  if (raw === "comma-dot") return "dot-prefix";
  return raw;
}

const LOAD_FAILED = "No se pudo cargar la configuración. Revisá tu conexión e intentá de nuevo.";
const SAVE_FAILED = "No se pudo guardar la configuración. Revisá tu conexión e intentá de nuevo.";

/** The stored settings, the defaults when there are none yet, or null when they could not be read. */
async function readConfig(db: SupabaseClient): Promise<UserConfig | null> {
  try {
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) return null;
    // maybeSingle() keeps "no settings yet" apart from a read that failed.
    const { data, error } = await db
      .from("user_config")
      .select("date_format, number_format, global_currency, global_rate_id")
      .eq("user_id", user.id)
      .maybeSingle<UserConfig>();
    if (error) return null;
    if (!data) return DEFAULTS;
    return { ...DEFAULTS, ...data, number_format: normaliseFmt(data.number_format) };
  } catch {
    return null;
  }
}

/** True only when the database confirms the write. */
async function writeConfig(db: SupabaseClient, config: UserConfig): Promise<boolean> {
  try {
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) return false;
    const { error } = await db.from("user_config").upsert(
      {
        user_id: user.id,
        date_format: config.date_format,
        number_format: config.number_format,
        global_currency: config.global_currency,
        global_rate_id: config.global_rate_id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );
    return !error;
  } catch {
    return false;
  }
}

export function useUserConfig() {
  const [config, setConfig] = useState<UserConfig>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Apart from `error`: only a load that succeeds makes this one untrue.
  const [loadError, setLoadError] = useState<string | null>(null);
  // What the database holds, to go back to when a write fails, and the change that put it there.
  const stored = useRef({ config: DEFAULTS, change: 0 });
  const changes = useRef(0);
  const latestFailed = useRef(false);

  // Until the stored settings have been read, the screen holds defaults that must not be saved over them.
  const ready = !loading && !loadError;

  const supabase = createClient();

  const load = useCallback(async () => {
    setLoading(true);
    const read = await readConfig(supabase);
    if (read) {
      stored.current = { config: read, change: changes.current };
      setConfig(read);
      setLoadError(null);
    } else {
      setLoadError(LOAD_FAILED);
    }
    setLoading(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void load();
  }, [load]);

  const update = useCallback(
    async (patch: Partial<UserConfig>) => {
      if (!ready) return;
      const change = ++changes.current;
      const next = { ...config, ...patch };
      latestFailed.current = false;
      setConfig(next);
      setError(null);
      setSaving(true);
      const written = await writeConfig(createClient(), next);
      // An earlier change that is confirmed late does not replace a later one.
      if (written && change > stored.current.change) stored.current = { config: next, change };
      if (change === changes.current) {
        latestFailed.current = !written;
        if (!written) setError(SAVE_FAILED);
        setSaving(false);
      }
      // The latest change carries the earlier ones, so it decides what shows. Once it has failed,
      // the screen shows what is stored, also when an earlier write is confirmed after that.
      if (latestFailed.current) setConfig(stored.current.config);
    },
    [config, ready]
  );

  return {
    config,
    loading,
    ready,
    saving,
    error,
    loadError,
    // Does not reject: a write that fails is reported through `error`.
    update: (patch: Partial<UserConfig>) => void update(patch),
  };
}
