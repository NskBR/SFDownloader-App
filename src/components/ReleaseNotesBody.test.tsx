import {cleanup,fireEvent,render,screen} from "@testing-library/react";
import {afterEach,expect,it} from "vitest";
import {ReleaseNotesBody} from "./ReleaseNotesBody";
import {FileIcon} from "./downloads/FileIcon";
const history = import.meta.glob<string>("../../docs/release-notes/**/*.txt", {
  eager:true, query:"?raw", import:"default",
});

afterEach(cleanup);
it.each(Object.entries(history))("renders categorized notes for %s",(_,notes)=>{
  render(<ReleaseNotesBody text={notes}/>);
  const headings = screen.getAllByRole("heading").map(el=>el.firstElementChild?.textContent);
  for(const group of screen.getAllByRole("group")) {
    expect(group.querySelector(".release-count")?.textContent).toBe(String(group.querySelectorAll("li").length));
  }
  const categories = _.includes("/en-US/") ? ["Improvements","Additions","Fixes"] : ["Melhorias","Adições","Correções"];
  expect(headings).toEqual(categories.filter(name=>notes.includes("## "+name)));
  const items = screen.getAllByRole("listitem");
  expect(items.map(item=>item.textContent?.trim())).toEqual(
    notes.split(/\r?\n/).filter(line=>line.startsWith("- ")).map(line=>line.slice(2))
  );
  for (const item of items) expect(item.querySelector("strong")).toBeTruthy();
});
it("uses the seal by default and preserves the actual extension",()=>{
  render(<FileIcon extension="rar"/>);
  const url = screen.getByRole("img").getAttribute("src")!;
  expect(decodeURIComponent(url)).toContain(">RAR</text>");
});

it("ships equivalent sections and item counts for every version in both languages",()=>{
  const shape=(text:string)=>text.split(/^## .+$/m).map(part=>part.match(/^- /gm)?.length??0);
  for(const [path,text] of Object.entries(history)){
    const base=path.replace("/en-US/","/");
    expect(shape(history[base])).toEqual(shape(text));
    expect(shape(history[base.replace("release-notes/","release-notes/en-US/")])).toEqual(shape(text));
  }
});

it("collapses and reopens each category independently",()=>{
  const {container}=render(<ReleaseNotesBody text={"## Melhorias\n- A\n## Correções\n- B"}/>);
  const [first,second]=container.querySelectorAll("details");
  expect(first.open && second.open).toBe(true);
  fireEvent.click(screen.getByText("Melhorias"));
  expect(first.open).toBe(false);
  expect(first.querySelector("summary .release-count")?.textContent).toBe("1");
  expect(second.open).toBe(true);
  fireEvent.click(screen.getByText("Melhorias"));
  expect(first.open).toBe(true);
});
