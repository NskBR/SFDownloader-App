import {fireEvent,cleanup,render,screen,waitFor} from "@testing-library/react";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
const mocks=vi.hoisted(()=>({open:vi.fn(),lastTransferError:vi.fn().mockResolvedValue(null),replaceDownloadUrl:vi.fn(),retryArchiveExtraction:vi.fn(),changeDownloadDestination:vi.fn(),getDownload:vi.fn(),resumeDownload:vi.fn(),extractionStatus:vi.fn()}));
vi.mock("@tauri-apps/plugin-dialog",()=>({open:mocks.open}));
vi.mock("../services/downloadService",()=>mocks);
vi.mock("@tauri-apps/api/event",()=>({listen:vi.fn(async()=>()=>{})}));
vi.mock("@tauri-apps/api/window",()=>({getCurrentWindow:()=>({show:async()=>{},setFocus:async()=>{},innerSize:async()=>({width:440,height:220}),scaleFactor:async()=>1,setSize:async()=>{},close:async()=>{},minimize:async()=>{}})}));
import {DownloadWindow} from "./DownloadWindow";
beforeEach(()=>{vi.clearAllMocks();mocks.lastTransferError.mockResolvedValue(null);});afterEach(cleanup);
it("shows details without waiting for extraction status",async()=>{
 mocks.extractionStatus.mockReturnValue(new Promise(()=>{}));
 mocks.getDownload.mockResolvedValue({id:"one",fileName:"example.zip",fileSize:1024,totalDownloaded:1024,speedCurrent:0,speedAverage:100,status:"completed",originalUrl:"https://example.com/file.zip",finalPath:"C:/Downloads/example.zip",extension:"zip",createdAt:"2026-11-01T00:00:00Z",completedAt:"2026-11-01T00:00:01Z"});
 render(<DownloadWindow downloadId="one"/>);
 await waitFor(()=>expect(screen.getByText("example.zip")).toBeTruthy());
 expect(mocks.getDownload).toHaveBeenCalledWith("one");
 const folder=screen.getByText(/Abrir pasta|Open Folder/i);
 expect(folder.compareDocumentPosition(screen.getByText(/Abrir arquivo|Open File/i)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
it("shows a structured loading state and reports lookup failures",async()=>{
 let reject!:(cause:Error)=>void;
 mocks.extractionStatus.mockResolvedValue(null);
 mocks.getDownload.mockReturnValue(new Promise((_,fail)=>{reject=fail;}));
 const {container}=render(<DownloadWindow downloadId="one"/>);
 expect(container.querySelector(".dw-loading-preview")).toBeTruthy();
 reject(new Error("Database unavailable"));
 expect((await screen.findByRole("alert")).textContent).toContain("Database unavailable");
});
it("retries the failed task in place",async()=>{
 mocks.getDownload.mockResolvedValue({id:"one",fileName:"example.zip",status:"failed",speedCurrent:0,speedAverage:0,fileSize:1024,totalDownloaded:0,originalUrl:"https://example.com/file.zip",finalPath:"C:/Downloads/example.zip",extension:"zip"});
 mocks.extractionStatus.mockResolvedValue(null);
 mocks.resumeDownload.mockResolvedValue({status:"downloading"});
 render(<DownloadWindow downloadId="one"/>);
 fireEvent.click(await screen.findByRole("button",{name:/Tentar novamente|Retry/}));
 await waitFor(()=>expect(mocks.resumeDownload).toHaveBeenCalledWith("one"));
});

function renderFailure(reason:string,archive=false) {
 const task={id:"one",fileName:"example.zip",status:archive?"completed":"failed",speedCurrent:0,speedAverage:0,fileSize:1024,totalDownloaded:archive?1024:512,originalUrl:"https://example.com/file.zip",finalPath:"C:/Downloads/example.zip",extension:"zip"};
 mocks.getDownload.mockResolvedValue(task);
 mocks.lastTransferError.mockResolvedValue(archive?null:reason);
 mocks.extractionStatus.mockResolvedValue(archive?reason:null);
 mocks.resumeDownload.mockResolvedValue({...task,status:"downloading"});
 render(<DownloadWindow downloadId="one"/>);
 return task;
}
it("checks the replacement before resuming the same transfer",async()=>{
 const task=renderFailure("HTTP 410 Gone");
 mocks.replaceDownloadUrl.mockRejectedValueOnce(new Error("Different file")).mockResolvedValueOnce(task);
 fireEvent.click(await screen.findByText(/Atualizar link|Update link/));
 const input=screen.getByLabelText(/Cole o novo link|Paste the new/);
 fireEvent.change(input,{target:{value:"https://example.org/wrong"}});
 fireEvent.click(screen.getByText(/Retomar|Resume/));
 await screen.findByText("Different file");
 expect(mocks.resumeDownload).not.toHaveBeenCalled();
 fireEvent.change(input,{target:{value:"https://example.org/new"}});
 fireEvent.click(screen.getByText(/Retomar|Resume/));
 await waitFor(()=>expect(mocks.resumeDownload).toHaveBeenCalledWith("one"));
 expect(mocks.replaceDownloadUrl).toHaveBeenLastCalledWith("one","https://example.org/new");
});
it("cancels or moves the partial file before resuming",async()=>{
 const task=renderFailure("Sem espaço no disco (os error 112)");
 mocks.open.mockResolvedValueOnce(null).mockResolvedValueOnce("D:/Downloads");
 mocks.changeDownloadDestination.mockResolvedValue(task);
 const button=await screen.findByText(/Alterar destino|Change folder/);
 fireEvent.click(button);
 await screen.findByText(/Alterar destino|Change folder/);
 expect(mocks.changeDownloadDestination).not.toHaveBeenCalled();
 expect(mocks.resumeDownload).not.toHaveBeenCalled();
 fireEvent.click(button);
 await waitFor(()=>expect(mocks.resumeDownload).toHaveBeenCalledWith("one"));
 expect(mocks.changeDownloadDestination).toHaveBeenCalledWith("one","D:/Downloads");
});
it("retries extraction without starting another download",async()=>{
 renderFailure("Erro na extração: Senha incorreta ou ausente.",true);
 mocks.retryArchiveExtraction.mockResolvedValue("OK");
 fireEvent.click(await screen.findByText(/Nova senha|New password/));
 const input=screen.getByLabelText(/Senha do arquivo|Archive password/);
 expect(input.getAttribute("type")).toBe("password");
 fireEvent.change(input,{target:{value:"test"}});
 fireEvent.click(screen.getByText(/^Extrair$|^Extract$/));
 await screen.findByText(/Abrir pasta|Open Folder/i);
 expect(mocks.retryArchiveExtraction).toHaveBeenCalledWith("one","test");
 expect(mocks.resumeDownload).not.toHaveBeenCalled();
});

it("shows the missing volume after the download completes", async () => {
  renderFailure("Aguardando partes do arquivo · falta a parte 2", true);
  expect(await screen.findByText(/falta a parte 2|missing part 2/)).toBeTruthy();
});
