import type {CSSProperties} from "react";
import {brandAssets} from "../domain/appLogo";
import "../styles/update-transfer-motion.css";

// Keep the approach paths clear of the percentage and size on the right.
const paths = [
  [-102, -36, -26], [50, 58, 24], [-88, 49, 20],
  [44, -59, 30], [-112, 9, -12], [-32, -60, 12],
];

export function UpdateTransferMotion({percentage}:{percentage:number|null}) {
  const progress = percentage === null ? null : Math.max(0, Math.min(100, percentage));
  return <div className="update-orbit" aria-hidden="true">
    {(progress === null || progress < 100) && paths.map(([x,y,tilt], index) => (
      <svg key={index} className="update-incoming" viewBox="0 0 16 20"
        style={{"--dx":x+"px","--dy":y+"px","--tilt":tilt+"deg",animationDelay:(-index*.6)+"s"} as CSSProperties}>
        <path d="M3 1h6l5 5v11a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2" fill="currentColor"/>
        <path d="M9 1v5h5" fill="white" opacity=".62"/>
        <path d="M4 10h7M4 13h4" stroke="var(--panel,#191e24)" strokeWidth="1.4" strokeLinecap="round"/>
      </svg>
    ))}
    <svg className="update-ring" viewBox="0 0 100 100" fill="none" strokeWidth="5">
      <circle cx="50" cy="50" r="46" stroke="currentColor" opacity=".12"/>
      <circle className={progress === null ? "is-waiting" : undefined}
        cx="50" cy="50" r="46" pathLength="100" stroke="currentColor"
        strokeLinecap="round" strokeDasharray="100" strokeDashoffset={100-(progress ?? 26)}
        opacity={progress === 0 ? 0 : 1}/>
    </svg>
    <img src={document.documentElement.dataset.brandUrl || brandAssets.original} alt=""/>
  </div>;
}
