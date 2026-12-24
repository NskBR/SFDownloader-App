import "../styles/release-notes-body.css";

const categories = ["Melhorias", "Adições", "Correções", "Improvements", "Additions", "Fixes"];

export function ReleaseNotesBody({text}:{text:string}) {
  const sections = text.split(/^## (Melhorias|Adições|Correções|Improvements|Additions|Fixes)\s*$/m);
  return <div className="release-copy">
    {sections[0].trim() && <div style={{whiteSpace:"pre-wrap"}}>{sections[0].trim()}</div>}
    {sections.map((heading,i) => {
      if (i%2===0) return null;
      const items = sections[i+1].trim().split(/^\s*-\s+/m).filter(Boolean);
      return <section key={i}>
        <h3 data-kind={categories.indexOf(heading) % 3}>{heading}</h3>
        <ul>{items.map((item,j)=>{
          const split = item.indexOf(" — ");
          return <li key={j}>{split>0 ? <><strong>{item.slice(0,split)}</strong>{item.slice(split)}</> : item}</li>;
        })}</ul>
      </section>;
    })}
  </div>;
}
