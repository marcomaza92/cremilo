import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  root: fileURLToPath(new URL("../../", import.meta.url)),
  // tsconfig keeps JSX for Next to compile, so the mockups need their own transform.
  oxc: { jsx: { runtime: "automatic" } },
  optimizeDeps: { entries: ["tools/design-preview/main.tsx"], include: ["react", "react-dom", "react-dom/client", "react/jsx-dev-runtime"] },
  server: { host: "127.0.0.1", port: 3200, strictPort: true },
});
