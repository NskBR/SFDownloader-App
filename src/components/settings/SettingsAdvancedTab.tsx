import {ChevronRight,Folder,Globe,Clock} from "lucide-react";
import { Bug, Download, Settings2, Upload, RotateCcw } from "../icons";
import { useRef } from "react";
import type { Translations } from "../../i18n";
import { Toggle } from "../ui/Toggle";

interface SettingsAdvancedTabProps {
  t: Translations;
  cssThemesEnabled: boolean;
  onCssThemesEnabledChange: (value:boolean)=>void;
  launchOnStartup: boolean;
  onLaunchOnStartupChange: (value: boolean) => void;
  onOpenBrowserIntegration: () => void;
  onOpenDebugWindow: () => void;
  onExportPreferences: () => void;
  onImportPreferences: (file: File) => void;
  onConfigureGlobalSchedule: () => void;
  onResetApplication:()=>void;
}

export function SettingsAdvancedTab({
  t,
  cssThemesEnabled,
  onCssThemesEnabledChange,
  launchOnStartup,
  onLaunchOnStartupChange,
  onOpenBrowserIntegration,
  onOpenDebugWindow,
  onExportPreferences,
  onImportPreferences,
  onConfigureGlobalSchedule,
  onResetApplication,
}: SettingsAdvancedTabProps) {
  const importInputRef = useRef<HTMLInputElement>(null);
  const a = t.settings.advancedTab;
  return (
    <div className="cfg-tab-view cfg-advanced">
      <div className="cfg-advanced-grid">
        <section className="cfg-card">
          <h3 className="cfg-card-title"><Settings2 size={17}/>{a.appGroup}</h3>
          <div className="cfg-item-row">
            <div><strong>{a.launchOnStartupLabel}</strong><p>{a.launchOnStartupDesc}</p></div>
            <Toggle label={a.launchOnStartupLabel} checked={launchOnStartup} onChange={onLaunchOnStartupChange}/>
          </div>
          <div className="cfg-item-row">
            <div><strong>{a.cssThemesTitle}</strong><p>{a.cssThemesDescription}</p></div>
            <Toggle label={a.cssThemesTitle} checked={cssThemesEnabled} onChange={onCssThemesEnabledChange}/>
          </div>
        </section>
        <section className="cfg-card">
          <h3 className="cfg-card-title"><Download size={17}/>{a.downloadsGroup}</h3>
          <button type="button" className="cfg-item-row" onClick={onOpenBrowserIntegration} aria-label={a.configureIntegrationBtn}>
            <Globe size={18}/><span><strong>{a.browserIntegrationCardTitle}</strong><small>{a.extensionBadge}</small></span><ChevronRight size={15}/>
          </button>
          <button type="button" className="cfg-item-row" onClick={onConfigureGlobalSchedule} aria-label={a.configureGlobalScheduleBtn}>
            <Clock size={18}/><span><strong>{a.globalScheduleTitle}</strong><small>{a.globalScheduleSubtitle}</small></span><ChevronRight size={15}/>
          </button>
        </section>
        <section className="cfg-card">
          <h3 className="cfg-card-title"><Folder size={17}/>{a.preferencesBackupTitle}</h3>
          <p>{a.preferencesBackupSubtitle}</p>
          <div className="cfg-advanced-actions">
            <button type="button" className="cfg-btn-alterar" aria-label={a.exportPreferencesBtn} onClick={onExportPreferences}><Download size={15}/>{a.exportAction}</button>
            <button type="button" className="cfg-btn-alterar" aria-label={a.importPreferencesBtn} onClick={()=>importInputRef.current?.click()}><Upload size={15}/>{a.importAction}</button>
            <input ref={importInputRef} type="file" accept="application/json,.json" hidden onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) onImportPreferences(file); event.currentTarget.value = ""; }} />
          </div>
        </section>
        <section className="cfg-card">
          <h3 className="cfg-card-title"><Bug size={17}/>{a.diagnostics}</h3>
          <p>{a.debugMenuSubtitle}</p>
          <div className="cfg-advanced-actions">
            <button type="button" className="cfg-btn-alterar" onClick={onOpenDebugWindow}>{a.openDebugMenuBtn}<ChevronRight size={14}/></button>
          </div>
        </section>
      </div>
      <div className="cfg-card reset-app-setting">
        <div><strong>{a.resetTitle}</strong><p>{a.resetDescription}</p></div>
        <button type="button" className="cfg-btn-alterar" onClick={onResetApplication}><RotateCcw size={15}/>{a.resetAction}</button>
      </div>
    </div>
  );
}
