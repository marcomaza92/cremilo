import type { ReactNode } from "react";
import Icon from "./Icon";
import styles from "./Content.module.css";

/** The words and fields inside a dialog. */
export const Step = ({ children }: { children: ReactNode }) => <p className={styles.step}>{children}</p>;

export const Text = ({ children, strong = false }: { children: ReactNode; strong?: boolean }) => (
  <p className={`${styles.text} ${strong ? styles.strong : ""}`}>{children}</p>
);

export const Small = ({ children }: { children: ReactNode }) => <p className={styles.small}>{children}</p>;

export const Info = ({ children }: { children: ReactNode }) => (
  <div className={styles.note}>
    <Icon name="info" size={18} />
    <p>{children}</p>
  </div>
);

export const Alert = ({ children }: { children: ReactNode }) => (
  <div className={`${styles.note} ${styles.alert}`} role="alert">
    <Icon name="alert" size={18} />
    <p>{children}</p>
  </div>
);

export const Summary = ({ lines }: { lines: string[] }) => (
  <ul className={`${styles.note} ${styles.summary}`}>
    {lines.map((line) => <li key={line}>{line}</li>)}
  </ul>
);
