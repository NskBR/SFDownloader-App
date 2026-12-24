import type { UpdateCheckResult } from "./downloadService";

const files = import.meta.glob<string>("../../docs/release-notes/**/*.txt", {
  eager: true, query: "?raw", import: "default",
});

function catalog(english: boolean) {
  return Object.fromEntries(Object.entries(files)
    .filter(([path]) => path.includes("/en-US/") === english)
    .map(([path, text]) => [path.split("/").pop()!.replace(/\.txt$/, ""), text.trim()]));
}

const pt = catalog(false);
const en = catalog(true);
export const releaseVersions = Array.from(new Set([...Object.keys(pt), ...Object.keys(en)]));

export function releaseNotes(version: string, language: string, remote?: UpdateCheckResult | null) {
  const current = remote?.latest_version === version ? remote : undefined;
  const english = current?.release_notes_en?.trim() || en[version];
  // Older manifests only include unstructured Portuguese. Prefer the local history.
  const legacy = current?.release_notes?.trim();
  const portuguese = legacy?.match(/^## (Melhorias|Adições|Correções)\s*$/m)
    ? legacy : pt[version] || legacy;
  return (language === "pt-BR" ? portuguese || english : english || portuguese) || "";
}
