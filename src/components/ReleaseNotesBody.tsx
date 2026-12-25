import { ChevronDown } from "lucide-react";
import "../styles/release-notes-body.css";

const categories = ["Melhorias", "Adições", "Correções", "Improvements", "Additions", "Fixes"];

export function ReleaseNotesBody({text}:{text:string}) {
  const sections = text.split(/^## (Melhorias|Adições|Correções|Improvements|Additions|Fixes)\s*$/m);
  return <div className="release-copy">
    {sections[0].trim() && <div style={{whiteSpace:"pre-wrap"}}>{sections[0].trim()}</div>}
    {sections.map((heading,i) => {
      if (i%2===0) return null;
      const items = sections[i+1].trim().split(/^\s*-\s+/m).filter(Boolean);
      return <details key={heading} open>
        <summary>
          <h3 data-kind={categories.indexOf(heading) % 3}>
            <span>{heading}</span>
            <span className="release-count">{items.length}</span>
            <ChevronDown size={17} aria-hidden="true" />
          </h3>
        </summary>
        <ul>{items.map((item,j)=>{
          const split = item.indexOf(" — ");
          return <li key={j}>{split>0 ? <><strong>{item.slice(0,split)}</strong>{item.slice(split)}</> : item}</li>;
        })}</ul>
      </details>;
    })}
  </div>;
}
