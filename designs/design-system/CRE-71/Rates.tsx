import type { ReactNode } from "react";
import AppShell from "./AppShell";
import Button from "./Button";
import Icon from "./Icon";
import styles from "./Rates.module.css";

const RATES = [
  { name: "Dólar Tarjeta", value: "1.950,00 ARS" },
  { name: "USD", value: "1.500,00 ARS" },
  { name: "EUR", value: "1.700,00 ARS" },
  { name: "YEN", value: null },
];
const UPDATED = "30/12/2026";

interface Props {
  view?: "list" | "empty" | "loading";
  /** The names to list, when not all of them. */
  only?: string[];
  /** A dialog over the screen. */
  children?: ReactNode;
}

const Unset = () => (
  <span className={styles.unset}>
    <Icon name="warning" size={12} />
    Sin configurar
  </span>
);

const RowActions = ({ name }: { name: string }) => (
  <>
    <span className={styles.iconActions}>
      <Button label={`Editar ${name}`}><Icon name="pencil" /></Button>
      <Button label={`Borrar ${name}`}><Icon name="trash" /></Button>
    </span>
    <span className={styles.textActions}>
      <Button>Editar</Button>
      <Button>Borrar</Button>
    </span>
  </>
);

/** Config > Tasas: a table from 820px up, cards on a phone. */
export default function Rates({ view = "list", only, children }: Props) {
  const rates = only ? RATES.filter((rate) => only.includes(rate.name)) : RATES;
  return (
    <AppShell>
      <table className={`${styles.table} ${view === "list" ? styles.filled : ""}`}>
        <thead>
          <tr className={styles.head}>
            <th>Nombre</th>
            <th>Valor</th>
            <th>Actualizada</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          {view === "list" &&
            rates.map((rate) => (
              <tr key={rate.name} className={styles.row}>
                <td className={styles.name}>{rate.name}</td>
                <td className={styles.value}>{rate.value ?? <Unset />}</td>
                <td className={styles.date}>
                  <span className={styles.dateLabel}>Actualizada </span>
                  {UPDATED}
                </td>
                <td className={styles.actions}><RowActions name={rate.name} /></td>
              </tr>
            ))}
          {view !== "list" && (
            <tr>
              <td className={`${styles.message} ${view === "empty" ? styles.empty : styles.loading}`} colSpan={4}>
                {view === "empty" ? (
                  <>
                    <strong>Sin tasas configuradas.</strong>
                    <span>Agregá una para cargar entradas en otra moneda.</span>
                  </>
                ) : (
                  <span role="status">Cargando tasas...</span>
                )}
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <div className={view === "list" ? styles.addAfterList : styles.addAfterMessage}>
        <Button>+ Agregar tasa</Button>
      </div>
      {children}
    </AppShell>
  );
}
