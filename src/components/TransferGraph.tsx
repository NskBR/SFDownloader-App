import { useEffect, useId, useRef, useState } from "react";
import { visibleInterval } from "../services/visibleInterval";

export function TransferGraph({ speed, running, percent, label }: {
  speed: number; running: boolean; percent?: number; label: string;
}) {
  const gradient = useId().replace(/:/g, "");
  const latest = useRef(speed);
  const [samples, setSamples] = useState<number[]>([]);
  useEffect(() => { latest.current = speed; }, [speed]);
  useEffect(() => {
    if (!running) return;
    return visibleInterval(() => {
      const value = Math.max(0, latest.current || 0);
      setSamples(previous => [...previous.slice(-59), value]);
    }, 1000);
  }, [running]);

  const peak = Math.max(1, ...samples);
  const points = samples.map((v, i) => [
    396 - (samples.length - 1 - i) * 392 / Math.max(9, samples.length - 1),
    35 - 30 * v / peak,
  ]);
  const path = points.map(([x,y], i) => (i ? "L" : "M") + x + " " + y).join(" ");
  const end = points[points.length - 1];
  return <div className="transfer-graph" role="progressbar" aria-label={label} aria-valuenow={percent}>
    <svg viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id={gradient} x2="0" y2="1">
        <stop stopColor="currentColor" stopOpacity=".38"/>
        <stop offset="1" stopColor="currentColor" stopOpacity=".02"/>
      </linearGradient></defs>
      <path d="M0 10H400 M0 23H400 M0 36H400" stroke="currentColor" opacity=".16" strokeDasharray="3 5"/>
      {end && <>
        <path d={path+" V40 H"+points[0][0]+" Z"} fill={"url(#"+gradient+")"}/>
        <path d={path} fill="none" stroke="currentColor" strokeWidth="1.7" vectorEffect="non-scaling-stroke" strokeLinejoin="round"/>
        <circle cx={end[0]} cy={end[1]} r="3" fill="currentColor"/>
      </>}
    </svg>
  </div>;
}
