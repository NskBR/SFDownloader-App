import {Check} from "../icons";

export function SpecialThemesCard({value,onApply}:{value?:"default"|"classic98";onApply:()=>void}){
 return <div className="cfg-theme-tile-wrapper"><button type="button" className={`cfg-theme-tile ${value==="classic98"?"is-selected":""}`} aria-label="Clássico 98" aria-pressed={value==="classic98"} onClick={onApply}>
 {value==="classic98"&&<div className="cfg-theme-check-badge"><Check size={12} strokeWidth={3}/></div>}
 <div className="cfg-theme-preview cfg-classic98-thumbnail" aria-hidden="true"><div className="classic98-thumb-title"><span>SF</span><i>×</i></div><div className="classic98-thumb-body"><aside/><main><i/><i/><b/></main></div></div>
 <div className="cfg-theme-info"><span className="cfg-theme-name">Clássico 98</span>{value==="classic98"&&<span className="cfg-theme-status">Atual</span>}</div>
 </button></div>;
}
