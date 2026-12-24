import {afterEach,it,expect,vi} from "vitest";
import {cleanup,render,screen,fireEvent,waitFor} from "@testing-library/react";
import {FolderSetup} from "./FolderSetup";
import {defaultSettings} from "../domain/settings";
import {createCategoryFolders} from "../services/folderService";
vi.mock("../services/folderService",()=>({createCategoryFolders:vi.fn(),chooseDownloadFolder:vi.fn()}));
vi.mock("./icons",()=>({Folder:()=>null,FileText:()=>null}));
afterEach(()=>{cleanup();vi.clearAllMocks();localStorage.clear();});
function start(){
 HTMLDialogElement.prototype.showModal=vi.fn();
 HTMLDialogElement.prototype.close=vi.fn();
 const save=vi.fn();
 render(<FolderSetup settings={{...defaultSettings,language:"pt-BR",rootDownloadFolder:"D:/Test"}} onSave={save} onClose={vi.fn()}/>);
 return save;
}
const click=(name:string)=>fireEvent.click(screen.getByText(name));
it.each(["Uma pasta","Conforme baixar","Criar todas agora"])("salva %s somente ao concluir",async mode=>{
 const save=start();
 click("Continuar");
 if(mode!=="Uma pasta"){click("Separar por tipo");click("Continuar");}
 click(mode);
 expect(createCategoryFolders).not.toHaveBeenCalled();
 click("Concluir");
 await waitFor(()=>expect(save).toHaveBeenCalledWith(expect.objectContaining({autoOrganizeEnabled:mode==="Criar todas agora",organizeFoldersOnDemand:mode==="Conforme baixar"})));
 expect(createCategoryFolders).toHaveBeenCalledTimes(mode==="Criar todas agora"?1:0);
});
it("descarta ao voltar e cancelar",()=>{
 const save=start();
 for(const name of ["Continuar","Separar por tipo","Continuar","Criar todas agora","Voltar","Voltar","Cancelar"])click(name);
 expect(save).not.toHaveBeenCalled();
 expect(createCategoryFolders).not.toHaveBeenCalled();
});

it("pula na última etapa sem criar pastas nem salvar as escolhas",()=>{
 const save=start();
 for(const name of ["Continuar","Separar por tipo","Continuar","Criar todas agora","Pular configuração"])click(name);
 expect(localStorage.getItem("sf-downloader.folder-setup.v1")).toBe("done");
 expect(save).not.toHaveBeenCalled();
 expect(createCategoryFolders).not.toHaveBeenCalled();
});
