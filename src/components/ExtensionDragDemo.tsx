import "../styles/extension-drag-demo.css";

export function ExtensionDragDemo({firefox=false}:{firefox?:boolean}) {
  return <svg className="extension-drag-demo" viewBox="0 0 340 112" aria-hidden="true" focusable="false"
    fill="none" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="56" cy="64" r="31" fill="var(--ember-soft)" stroke="currentColor" strokeDasharray="2 5"/>
    <path d="M92 54 Q145 11 199 46" stroke="currentColor" strokeWidth="2" strokeDasharray="1 6" opacity=".65"/>
    <path d="m193 37 7 10-12 1" stroke="currentColor" strokeWidth="2"/>
    <rect x="210" y="9" width="122" height="94" rx="12" fill="var(--panel)" stroke="var(--line)"/>
    {[222,229,236].map(cx=><circle key={cx} cx={cx} cy="22" r="2" fill="currentColor" opacity=".7"/>)}
    <rect x="247" y="18" width="74" height="8" rx="4" fill="var(--surface-2)"/>
    <rect x="220" y="35" width="102" height="58" rx="8" stroke="currentColor" strokeDasharray="4 4" fill="var(--ember-soft)"/>
    <path d="M271 56v16m-8-8h16" stroke="currentColor" strokeWidth="2" opacity=".45"/>
    <g className="drop-confirm">
      <circle cx="271" cy="64" r="18" fill="var(--panel)" stroke="currentColor" strokeWidth="2"/>
      <path d="m263 64 6 6 11-12" stroke="currentColor" strokeWidth="3"/>
    </g>
    <g className="drop-flight">
      <g className="drop-tile">
        <rect x="33" y="41" width="46" height="46" rx="13" fill="var(--surface)" stroke="currentColor" strokeWidth="1.5"/>
        {firefox ? <text x="56" y="69" textAnchor="middle" fill="currentColor" fontSize="15" fontWeight="700">XPI</text>
          : <path d="M43 56h10l4 4h12v13H43Zm0 5h26" stroke="currentColor" strokeWidth="2" fill="var(--ember-soft)"/>}
      </g>
      <path className="drop-pointer" d="M67 70l4 21 5-6 6 9 4-3-6-9 8-1Z" fill="var(--text)" stroke="var(--panel)" strokeWidth="2"/>
    </g>
  </svg>;
}
