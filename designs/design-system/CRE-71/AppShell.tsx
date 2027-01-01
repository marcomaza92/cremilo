import type { ReactNode } from "react";
import styles from "./AppShell.module.css";

/** The signed-in frame of the app with Config open: a sidebar, or a header on a phone. */
export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className={styles.shell}>
      <nav className={styles.nav}>
        <p className={styles.brand}>Cremilo</p>
        <ul className={styles.links}>
          <li className={styles.link}>Overview</li>
          <li className={`${styles.link} ${styles.active}`} aria-current="page">Config</li>
        </ul>
        <button type="button" className={styles.logout}>Logout</button>
      </nav>
      <main className={styles.main}>
        <h1 className={styles.title}>Configuración</h1>
        <h2 className={styles.section}>Tasas</h2>
        {children}
      </main>
    </div>
  );
}
