"use client";

import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import ErrorBanner from "@/app/components/ErrorBanner/ErrorBanner";
import { createClient } from "@/utils/supabase/client";
import { Rate } from "@/app/hooks/useRates";
import { useSharedUserConfig } from "./SharedUserConfig";
import styles from "./GlobalCurrencySection.module.css";

const CURRENCIES = ["ARS", "USD", "EUR"] as const;
type Currency = (typeof CURRENCIES)[number];

/** The user's rates, or null when they could not be read. */
async function readRates(db: SupabaseClient): Promise<Rate[] | null> {
  try {
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) return null;
    const { data, error } = await db
      .from("rates")
      .select("id, name, value")
      .eq("user_id", user.id)
      .order("name", { ascending: true });
    return error ? null : (data as Rate[]);
  } catch {
    return null;
  }
}

export default function GlobalCurrencySection({ loadErrorShownAbove = false }: { loadErrorShownAbove?: boolean }) {
  const { config, loading, ready, saving, error, loadError, update } = useSharedUserConfig("global-currency");
  const [rates, setRates] = useState<Rate[]>([]);
  const [ratesLoading, setRatesLoading] = useState(true);
  const [ratesFailed, setRatesFailed] = useState(false);

  const currency = config.global_currency as Currency;
  const showRateSelector = currency !== "ARS";

  useEffect(() => {
    async function loadRates() {
      setRatesLoading(true);
      const read = await readRates(createClient());
      if (read) setRates(read);
      setRatesFailed(!read);
      setRatesLoading(false);
    }
    void loadRates();
  }, []);

  function setCurrency(next: Currency) {
    update({
      global_currency: next,
      global_rate_id: next === "ARS" ? null : config.global_rate_id,
    });
  }

  const selectedRate = rates.find((r) => r.id === config.global_rate_id);

  if (loading) return <p className={styles.currency__empty}>Cargando...</p>;

  return (
    <div className={styles.currency} aria-busy={saving}>
      {loadError && !loadErrorShownAbove && <ErrorBanner message={loadError} />}
      {error && <ErrorBanner message={error} />}

      <div className={styles.currency__row}>
        <span className={styles.currency__label}>Moneda predeterminada</span>
        <div
          className={styles.currency__toggleGroup}
          role="group"
          aria-label="Moneda predeterminada"
        >
          {CURRENCIES.map((c) => (
            <button
              key={c}
              type="button"
              disabled={!ready}
              className={`${styles.currency__toggle} ${currency === c ? styles["currency__toggle--active"] : ""}`}
              aria-pressed={currency === c}
              onClick={() => setCurrency(c)}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {showRateSelector && (
        <div className={styles.currency__row}>
          <label
            className={styles.currency__label}
            htmlFor="global-rate-select"
          >
            Tasa de cambio ({currency}/ARS)
          </label>
          {ratesLoading ? (
            <span className={styles.currency__hint}>Cargando tasas...</span>
          ) : ratesFailed ? (
            <ErrorBanner message="No se pudieron cargar las tasas. Revisá tu conexión e intentá de nuevo." />
          ) : rates.length === 0 ? (
            <span className={styles.currency__hint}>
              Agregá una tasa en la sección TASAS primero.
            </span>
          ) : (
            <select
              id="global-rate-select"
              className={styles.currency__select}
              value={config.global_rate_id ?? ""}
              onChange={(e) =>
                update({ global_rate_id: e.target.value || null })
              }
              aria-label={`Seleccionar tasa de cambio ${currency} a ARS`}
            >
              <option value="">— Seleccionar tasa —</option>
              {rates.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.value})
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {showRateSelector && selectedRate && (
        <div
          className={styles.currency__preview}
          aria-label="Vista previa de conversión"
        >
          <span className={styles.currency__previewLabel}>Vista previa</span>
          <span className={styles.currency__previewValue}>
            1 {currency} = {selectedRate.value.toLocaleString("es-AR")} ARS
          </span>
        </div>
      )}
    </div>
  );
}
