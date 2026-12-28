import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {it,expect,vi,afterEach} from "vitest";
import {invoke} from "@tauri-apps/api/core";
import {ArchivePassword} from "./ArchivePassword";
vi.mock("@tauri-apps/api/core",()=>({invoke:vi.fn()}));
afterEach(()=>{cleanup();vi.resetAllMocks();});
const props={enabled:true,value:"",onChange:vi.fn(),save:false,onSave:vi.fn(),placeholder:"Senha",pt:true};
it("loads labels only and fills the chosen password",async()=>{
  vi.mocked(invoke).mockResolvedValueOnce([{id:"1",site:"example.org"}]).mockResolvedValueOnce(" teste ");
  render(<ArchivePassword {...props}/>);
  fireEvent.focus(screen.getByPlaceholderText("Senha"));
  const item=await screen.findByText("example.org");
  expect(invoke).toHaveBeenCalledTimes(1);
  fireEvent.click(item);
  await waitFor(()=>expect(props.onChange).toHaveBeenCalledWith(" teste "));
  expect(screen.queryByText("example.org")).toBeNull();
});
it("opts in explicitly and deletes a saved entry without filling",async()=>{
  vi.mocked(invoke).mockResolvedValueOnce([{id:"1",site:"example.org"}]).mockResolvedValueOnce([]);
  render(<ArchivePassword {...props}/>);
  fireEvent.click(screen.getByLabelText("Salvar senha"));
  expect(props.onSave).toHaveBeenCalledWith(true);
  fireEvent.focus(screen.getByPlaceholderText("Senha"));
  fireEvent.click(await screen.findByLabelText("Excluir senha"));
  await waitFor(()=>expect(screen.queryByText("example.org")).toBeNull());
  expect(invoke).toHaveBeenCalledWith("archive_vault",{action:"remove",id:"1"});
  expect(props.onChange).not.toHaveBeenCalled();
});
