interface Props {
  title: string;
  subtitle: string;
  autoSavedLabel: string;
  saved: boolean;
  action?: import("react").ReactNode;
}

export function SettingsHeader({ title, subtitle, autoSavedLabel, saved, action }: Props) {
  return (
    <header className="cfg-header">
      <div>
        <h1 className="cfg-title">{title}</h1>
        <p className="cfg-subtitle">{subtitle}</p>
      </div>
      <div className="cfg-header-actions">
        {saved && <span className="cfg-autosave">{autoSavedLabel}</span>}
        {action}
      </div>
    </header>
  );
}