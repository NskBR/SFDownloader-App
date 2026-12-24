import type { AppSettings } from "../../domain/settings";
import { FileIcon } from "../downloads/FileIcon";

type Style = NonNullable<AppSettings["fileIconStyle"]>;
const styles: Record<Style,string> = {
  auto:"Seguir o tema", selo:"Selo", classic:"Clássico", dobra:"Dobra",
  cristal:"Cristal", linha:"Linha", bloco:"Bloco", objetos:"Objetos", pixel:"Pixel",
};

export function FileIconPicker({value,onChange}:{value:Style;onChange:(style:Style)=>void}) {
  return <div className="file-style-picker">
    <p>Seguir o tema usa Selo por padrão e Pixel no Clássico 98.</p>
    <div>{(Object.keys(styles) as Style[]).map(style =>
      <button type="button" key={style} aria-pressed={value===style} onClick={()=>onChange(style)}>
        <span aria-hidden="true">{["mp4","zip","mp3"].map(extension =>
          <FileIcon key={extension} extension={extension} width={30} height={36}
            variant={style==="auto" ? (document.documentElement.dataset.interfaceStyle==="classic98"?"pixel":"selo") : style}/>
        )}</span>{styles[style]}
      </button>
    )}</div>
  </div>;
}
