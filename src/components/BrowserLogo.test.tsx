import {render,waitFor} from "@testing-library/react";
import {it,expect,vi} from "vitest";
import {invoke} from "@tauri-apps/api/core";
import {BrowserLogo} from "./BrowserLogo";

vi.mock("@tauri-apps/api/core",()=>({invoke:vi.fn(async()=>({Brave:"data:image/png;base64,AA=="}))}));

it("uses one local lookup for all profiles and falls back for unknown browsers",async()=>{
  const {container}=render(<><BrowserLogo name="Brave"/><BrowserLogo name="Brave"/><BrowserLogo name="Other"/></>);
  await waitFor(()=>expect(container.querySelectorAll("img")).toHaveLength(2));
  expect(container.querySelector("svg")).toBeTruthy();
  expect(invoke).toHaveBeenCalledOnce();
  expect(invoke).toHaveBeenCalledWith("browser_icons");
});
