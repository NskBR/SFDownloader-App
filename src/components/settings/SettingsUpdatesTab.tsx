import { ReleaseNotesBody } from "../ReleaseNotesBody";
import { useEffect, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { checkForUpdates } from "../../services/downloadService";
import type { Translations } from "../../i18n";
import { useTranslation } from "../../i18n";
import { RefreshCw } from "../icons";

import { releaseNotes, releaseVersions } from "../../services/releaseNotes";
import type { UpdateCheckResult } from "../../services/downloadService";

export function SettingsUpdatesTab({ t }: { t: Translations }) {
  const { language } = useTranslation();
  const pt = language === "pt-BR";
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<UpdateCheckResult | null>(null);
  const [failed, setFailed] = useState(false);
  const message = checking ? "" : failed ? t.settings.advancedTab.updateCheckFailed
    : !result ? "" : result.available
      ? t.settings.advancedTab.updateAvailable.replace("{version}", result.latest_version)
      : t.settings.advancedTab.upToDate;
  const [chosen, setSelected] = useState<string | null>(null);
  const [currentVersion, setCurrentVersion] = useState("");
  useEffect(() => { let active = true; void getVersion().then(version => {
    if (active) setCurrentVersion(version);
  }).catch(() => {}); return () => { active = false; }; }, []);
  const versions = [...releaseVersions];
  if (result && !versions.includes(result.latest_version) && releaseNotes(result.latest_version, language, result)) {
    versions.push(result.latest_version);
  }
  versions.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  const selected = chosen && versions.includes(chosen) ? chosen : versions.includes(currentVersion) ? currentVersion : versions[0];
  const activeVersion = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    activeVersion.current?.scrollIntoView?.({block:"nearest",inline:"nearest"});
  }, [selected]);
  const check = async () => {
    if (checking) return;
    setChecking(true);
    setFailed(false);
    try {
      setResult(await checkForUpdates());
    } catch {
      setFailed(true);
    } finally {
      setChecking(false);
    }
  };
  return <div className="cfg-tab-view cfg-updates-view">
    {selected && <section className="history-pane" aria-label={pt ? "Notas da atualização" : "Release notes"}>
      <nav className="history-versions" aria-label={pt ? "Versões" : "Versions"}>
        <div>
          {versions.map(version => <button type="button" key={version}
            ref={version === selected ? activeVersion : undefined}
            aria-current={version === selected ? "true" : undefined}
            onClick={() => setSelected(version)}>
            <span>v{version}</span>
            {version === currentVersion && <small>{pt ? "Atual" : "Current"}</small>}
          </button>)}
        </div>
        <footer className="history-check">
          {message && <p className="cfg-update-result" role={failed ? "alert" : "status"}>{message}</p>}
          <button type="button" className="cfg-btn-alterar" aria-label={checking ? t.settings.advancedTab.checkingUpdates : t.settings.advancedTab.checkUpdates} disabled={checking} onClick={() => void check()}>
            <RefreshCw size={15} aria-hidden="true" />
            {checking ? t.settings.advancedTab.checkingUpdates : (pt ? "Verificar agora" : "Check now")}
          </button>
        </footer>
      </nav>
      <section key={selected+language} className="history-reader" aria-label={`${pt ? "Notas da atualização" : "Release notes"} v${selected}`} tabIndex={0}>
        <ReleaseNotesBody text={releaseNotes(selected, language, result)}/>
      </section>
    </section>}
  </div>;
}
