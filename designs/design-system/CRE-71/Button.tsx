import type { ReactNode } from "react";
import styles from "./Button.module.css";

interface Props {
  children: ReactNode;
  primary?: boolean;
  /** Names an icon-only button. */
  label?: string;
}

export default function Button({ children, primary = false, label }: Props) {
  const kind = primary ? styles.primary : label ? styles.icon : "";
  return (
    <button type="button" className={`${styles.button} ${kind}`} aria-label={label}>
      {children}
    </button>
  );
}
