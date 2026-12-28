import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {it,expect,vi,afterEach,beforeAll} from "vitest";
import {invoke} from "@tauri-apps/api/core";
import {ArchiveVaultManager} from "./ArchiveVaultManager";
vi.mock("@tauri-apps/api/core",()=>({invoke:vi.fn()}));
beforeAll(()=>{
  HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  HTMLDialogElement.prototype.close=function(){this.open=false;};
});
afterEach(()=>{cleanup();vi.resetAllMocks();});
async function open(){
  vi.mocked(invoke).mockResolvedValueOnce([{id:"1",site:"example.org"}]);
  render(<ArchiveVaultManager english={false}/>);
  fireEvent.click(screen.getByText("Senhas de extração"));
  await screen.findByText("example.org");
}
it("filters labels and only fetches the selected secret on demand",async()=>{
  await open();
  fireEvent.change(screen.getByLabelText("Buscar"),{target:{value:"other"}});
  expect(screen.getByText("Nenhum resultado.")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Buscar"),{target:{value:"EXAMPLE"}});
  expect(invoke).toHaveBeenCalledTimes(1);
  vi.mocked(invoke).mockResolvedValueOnce("test-only");
  fireEvent.click(screen.getByLabelText("Mostrar senha"));
  await screen.findByText("test-only");
  fireEvent.blur(window);
  expect(screen.queryByText("test-only")).toBeNull();
});
it("requires explicit confirmation to delete",async()=>{
  await open();
  fireEvent.click(screen.getByLabelText("Excluir senha"));
  expect(invoke).toHaveBeenCalledTimes(1);
  vi.mocked(invoke).mockResolvedValueOnce([]);
  fireEvent.click(screen.getByText("Excluir"));
  await screen.findByText("Nenhuma senha salva.");
  expect(invoke).toHaveBeenCalledWith("archive_vault",{action:"remove",id:"1"});
});
it("keeps existing secrets out of rename requests",async()=>{
  await open();
  fireEvent.click(screen.getByLabelText("Editar senha"));
  fireEvent.change(screen.getByLabelText("Site ou nome"),{target:{value:"Outro"}});
  vi.mocked(invoke).mockResolvedValueOnce([{id:"1",site:"Outro"}]);
  fireEvent.click(screen.getByText("Salvar"));
  await waitFor(()=>expect(invoke).toHaveBeenCalledWith("archive_vault",{action:"upsert",id:"1",site:"Outro"}));
});
