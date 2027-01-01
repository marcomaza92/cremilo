import Icon from "./Icon";
import styles from "./Content.module.css";

interface Props {
  label: string;
  value?: string;
  placeholder?: string;
  suffix?: string;
  /** Shows a list of choices instead of a text box. */
  choice?: boolean;
  focused?: boolean;
  error?: string | undefined;
  help?: string;
}

export default function Field({ label, value, placeholder, suffix, choice = false, focused = false, error, help }: Props) {
  const id = `field-${label.toLowerCase()}`;
  const state = error ? styles.invalid : focused ? styles.focused : "";
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>{label}</label>
      <div className={`${styles.control} ${state}`}>
        {choice ? (
          <button type="button" id={id} className={`${styles.input} ${value ? "" : styles.unchosen}`} aria-haspopup="listbox">
            {value ?? placeholder}
          </button>
        ) : (
          <input id={id} className={styles.input} defaultValue={value} placeholder={placeholder} aria-invalid={Boolean(error)} />
        )}
        {choice && <Icon name="chevron" size={16} />}
        {suffix && <span className={styles.suffix}>{suffix}</span>}
      </div>
      {error && (
        <p className={styles.error}>
          <Icon name="alert" size={14} />
          {error}
        </p>
      )}
      {help && <p className={styles.help}>{help}</p>}
    </div>
  );
}
