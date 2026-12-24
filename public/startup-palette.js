(() => {
  const label = window.__TAURI_INTERNALS__?.metadata?.currentWindow?.label;
  if (label && label !== "main") return;
  const root = document.documentElement;
  root.dataset.bootMain = "true";
  try {
    const palette = JSON.parse(localStorage.getItem("sfd-startup-palette") || "null");
    if (!palette) return;
    for (const key of ["background", "surface", "text", "accent"]) {
      const value = palette[key];
      const property = key === "background" ? "background" : "color";
      if (typeof value === "string" && value.length < 4096 && !/url\s*\(/i.test(value) && CSS.supports(property, value)) {
        root.style.setProperty("--boot-" + key, value);
      }
    }
    if (palette.motion === false) root.dataset.bootMotion = "false";
  } catch { /* Use the built-in palette when the snapshot is missing or invalid. */ }
})();
