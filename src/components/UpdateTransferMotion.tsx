import {brandAssets} from "../domain/appLogo";
import "../styles/update-transfer-motion.css";

export function UpdateTransferMotion({percentage}:{percentage:number|null}) {
  const complete=percentage!==null && percentage>=100;
  return <svg className="update-transfer-motion" viewBox="0 0 380 112" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="transfer-face" x2="0.2" y2="1">
        <stop stopColor="currentColor" stopOpacity=".42"/>
        <stop offset="1" stopColor="currentColor" stopOpacity=".08"/>
      </linearGradient>
      <linearGradient id="transfer-sheet" x2="0" y2="1">
        <stop stopColor="#fff"/><stop offset="1" stopColor="#d4e2f5"/>
      </linearGradient>
    </defs>
    <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path opacity=".26" strokeDasharray="1 7" d="M78 70Q190 -23 302 70"/>
      <path className="transfer-trace" opacity=".8" pathLength="100" strokeDasharray="100"
        strokeDashoffset={100-(percentage??0)} d="M78 70Q190 -23 302 70"/>
    </g>
    {[34,258].map(x=><g key={x} transform={`translate(${x} 36)`}>
      <ellipse cx="44" cy="60" rx="38" ry="4" fill="currentColor" opacity=".11"/>
      <path d="M4 46V9Q4 2 11 2H31Q34 2 37 5L43 11H76Q84 11 84 19V46Z" fill="currentColor" opacity=".75"/>
      <rect x="12" y="16" width="64" height="28" rx="4" fill="url(#transfer-sheet)"/>
    </g>)}
    {!complete && [0,1].map(i=><g className="transfer-parcel" key={i} style={{animationDelay:i?"-1.6s":"0s"}}>
      <path d="M-10 -16H4L13 -7V13Q13 16 10 16H-10Q-13 16 -13 13V-13Q-13 -16 -10 -16" fill="url(#transfer-sheet)"/>
      <path d="M4 -16V-7H13" fill="#9caec9"/>
      <path d="M-6 0H6M-6 6H2" stroke="#506680" strokeWidth="2" strokeLinecap="round"/>
    </g>)}
    {[34,258].map(x=><g key={x} transform={`translate(${x} 36)`}>
      {[0,1].map(n=><path key={n} d="M7 21H81Q89 21 87 29L82 52Q81 58 74 58H14Q7 58 6 52L1 29Q-1 21 7 21Z"
        fill={n?"url(#transfer-face)":"var(--panel)"} stroke="currentColor" strokeWidth="1.4"/>)}
      {x===34?<path d="M44 30V45M37 39L44 46L51 39" fill="none" stroke="var(--text)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>:
        <image href={document.documentElement.dataset.brandUrl||brandAssets.crema} x="32" y="26" width="27" height="27"/>}
    </g>)}
  </svg>;
}
