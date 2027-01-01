import type { ReactNode } from "react";
import Button from "./Button";
import Icon from "./Icon";
import styles from "./Dialog.module.css";

interface Props {
  title: string;
  /** The last one is the main action. */
  actions: [string, string];
  /** Puts the buttons one above the other on a phone, for labels too long to share a line. */
  stack?: boolean;
  children: ReactNode;
}

export default function Dialog({ title, actions, stack = false, children }: Props) {
  return (
    <div className={styles.scrim}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="dialog-title">
        <header className={styles.header}>
          <h2 id="dialog-title" className={styles.title}>{title}</h2>
          <button type="button" className={styles.close} aria-label="Cerrar">
            <Icon name="close" size={22} />
          </button>
        </header>
        <div className={styles.body}>
          {children}
          <footer className={`${styles.footer} ${stack ? styles.stack : ""}`}>
            <Button>{actions[0]}</Button>
            <Button primary>{actions[1]}</Button>
          </footer>
        </div>
      </div>
    </div>
  );
}
