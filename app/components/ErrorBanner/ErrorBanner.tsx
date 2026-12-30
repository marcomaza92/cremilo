import styles from "./ErrorBanner.module.css";

export default function ErrorBanner({ message }: { message: string }) {
  return (
    <p className={styles.banner} role="alert">
      {message}
    </p>
  );
}
