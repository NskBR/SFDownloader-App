import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  // Adjust text without scaling geometry or changing @font-face descriptors.
  css: { postcss: { plugins: [{
    postcssPlugin: "sf-text-size",
    Once(root) {
      root.walkDecls(/^font(-size|-weight)?$/, decl => {
        if (decl.parent?.type !== "rule") return;
        if (decl.prop !== "font-size") {
          decl.value = decl.value.replace(/^(normal|bold|[1-9]\d{2})(?=\s|$)/, weight => {
            const base = weight === "bold" ? 700 : weight === "normal" ? 400 : Number(weight);
            return 'clamp(100, ' + base + ' + var(--sf-weight-offset, 0), 900)';
          });
        }
        decl.value = decl.value.replace(/(^|\s)(\d+(?:\.\d+)?px)(?=\s|\/|$)/,
          "$1calc($2 * var(--sf-font-scale, 1))");
      });
    },
  }] } },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: "127.0.0.1",
    watch: {
      ignored: ["**/src-tauri/target/**", "**/target/**", "**/dist/**", "**/src-tauri/resources/media-tools/**", "**/scratch/media-tools/**", "**/scratch/media-test-target/**", "**/release/**"],
    },
  },
});
