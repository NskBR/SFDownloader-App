import {render,screen,fireEvent,waitFor} from "@testing-library/react";
import {it,expect,vi} from "vitest";
import type {Translations} from "../../i18n";
import {SettingsUpdatesTab} from "./SettingsUpdatesTab";

const locale=vi.hoisted(()=>({language:"pt-BR"}));
vi.mock("../../i18n",()=>({useTranslation:()=>locale}));
vi.mock("@tauri-apps/api/app",()=>({getVersion:async()=>"2.0.6"}));
vi.mock("../../services/downloadService",()=>({checkForUpdates:vi.fn()}));

it("opens installed notes inline and resets the reading pane on version changes",async()=>{
  const t={settings:{advancedTab:{updatesDescription:"Atualizações",checkUpdates:"Consultar"}}} as Translations;
  const {container,rerender}=render(<SettingsUpdatesTab t={t}/>);
  await waitFor(()=>expect(container.querySelector("[aria-current]")?.textContent).toContain("2.0.6"));
  expect(screen.getByRole("button",{name:"Consultar"}).closest("footer")).toBeTruthy();
  expect(container.querySelector(".history-pane > header")).toBeNull();
  expect(container.querySelector(".cfg-card")).toBeNull();
  const reader=container.querySelector(".history-reader")!;
  reader.scrollTop=100;
  fireEvent.click(screen.getByRole("button",{name:"v2.0.4"}));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(container.querySelector(".history-reader")?.scrollTop).toBe(0);
  expect(container.querySelector(".history-reader")?.getAttribute("aria-label")).toContain("2.0.4");
  expect(container.querySelector(".history-reader")?.textContent).not.toBe(reader.textContent);
  locale.language="en-US";
  rerender(<SettingsUpdatesTab t={t}/>);
  expect(container.querySelector("[aria-current]")?.textContent).toContain("2.0.4");
  expect(container.querySelector(".history-reader")?.textContent).toContain("Older extensions");
  expect(screen.getByText("Improvements")).toBeTruthy();
  locale.language="pt-BR";
  rerender(<SettingsUpdatesTab t={t}/>);
  expect(screen.getByText("Melhorias")).toBeTruthy();
});
