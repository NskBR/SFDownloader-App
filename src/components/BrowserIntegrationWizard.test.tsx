import {render,screen,fireEvent,cleanup,waitFor} from '@testing-library/react';
import {it,expect,vi,afterEach} from 'vitest';
import {invoke} from '@tauri-apps/api/core';
import {BrowserIntegrationWizard} from './BrowserIntegrationWizard';
vi.mock('@tauri-apps/api/core',()=>({invoke:vi.fn(async(command:string)=>command==='browser_extension_diagnostics'?{connected:false,instances:[]}:command==='browser_extension_status'?false:'C:/extension')}));
vi.mock('../services/downloadService',()=>({browserExtensionConnected:vi.fn(async()=>false),browserExtensionDiagnostics:vi.fn(async()=>({connected:false,listening:true,port:17831,error:null})),revealInFolder:vi.fn(),openFile:vi.fn()}));
afterEach(cleanup);
it('guides installation one step at a time with progress and back controls',async()=>{
 const close=vi.fn();render(<BrowserIntegrationWizard onClose={close}/>);
 expect(screen.getByRole('dialog')).toBeTruthy();expect(screen.getByRole('progressbar').getAttribute('value')).toBe('1');
 expect(screen.getByRole('progressbar').getAttribute('max')).toBe('2');
 fireEvent.click(screen.getByRole('button',{name:'Continuar'}));
 expect(screen.getByRole('progressbar').getAttribute('value')).toBe('2');
 expect(screen.getByRole('button',{name:/Copiar/})).toBeTruthy();
 expect(screen.queryByRole('button',{name:/Abrir p/})).toBeNull();
 expect(screen.getByRole('button',{name:/Arrastar/})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Voltar às conexões'}));
 expect(screen.getByRole('progressbar').getAttribute('value')).toBe('1');
 expect(screen.getByRole('region',{name:'Navegadores conectados'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Continuar'}));
 expect(screen.queryByText('Confira a conexão')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:/Concluir/}));expect(close).toHaveBeenCalledOnce();
});
it('uses Firefox installation instructions without developer mode',async()=>{
 render(<BrowserIntegrationWizard onClose={()=>{}}/>);
 fireEvent.click(screen.getByRole('button',{name:/Firefox/}));
 fireEvent.click(screen.getByRole('button',{name:'Continuar'}));
 expect(screen.queryByRole('button',{name:/Abrir p/})).toBeNull();
 expect((await screen.findByRole('button',{name:'Instalar no Firefox'})).closest('footer')).toBeTruthy();
});

it('updates an outdated Chromium instance without leaving its card',async()=>{
 vi.mocked(invoke).mockImplementation(async(command:string)=>command==='request_browser_update'?'manual':command==='browser_extension_diagnostics'?{connected:true,availableVersion:'0.4.1',instances:[{id:'test-brave',browserName:'Brave',version:'0.4.0',connected:true,outdated:true,legacy:false}]} as any:'C:/extension');
 render(<BrowserIntegrationWizard onClose={()=>{}}/>);
 fireEvent.click(await screen.findByRole('button',{name:'Atualizar extensão do Brave'}));
 expect(await screen.findByText(/Arquivos prontos/)).toBeTruthy();expect(screen.getByRole('progressbar').getAttribute('value')).toBe('1');
});
it('drags the prepared XPI rather than the Chromium folder',async()=>{
 vi.mocked(invoke).mockImplementation(async(command:string)=>command==='get_firefox_xpi_path'?'C:/extension/test.xpi' as any:{instances:[]});
 render(<BrowserIntegrationWizard onClose={()=>{}}/>);
 fireEvent.click(screen.getByRole('button',{name:/Firefox/}));
 fireEvent.click(screen.getByRole('button',{name:'Continuar'}));
 const target=screen.getByRole('button',{name:/Arrastar XPI/});
 await waitFor(()=>expect(target.hasAttribute('disabled')).toBe(false));
 fireEvent.mouseDown(target,{button:0});
 expect(invoke).toHaveBeenCalledWith('start_drag_folder',{path:'C:/extension/test.xpi'});
});
it('keeps Firefox confirmation on the instance card',async()=>{
 vi.mocked(invoke).mockImplementation(async(command:string)=>command==='request_browser_update'?'confirm':command==='browser_extension_diagnostics'?{connected:true,availableVersion:'0.4.1',instances:[{id:'test-firefox',browserName:'Firefox',version:'0.4.0',connected:true,outdated:true,legacy:false}]} as any:'C:/extension');
 render(<BrowserIntegrationWizard onClose={()=>{}}/>);
 fireEvent.click(await screen.findByRole('button',{name:'Atualizar extensão do Firefox'}));
 expect(await screen.findByText('Confirme a instalação no Firefox.')).toBeTruthy();expect(screen.getByRole('progressbar').getAttribute('value')).toBe('1');
});

it('keeps unsigned XPI information out of browser selection and shows a compact notice only on installation',async()=>{
 vi.mocked(invoke).mockImplementation(async(command:string)=>{
  if(command==='get_firefox_xpi_path')throw new Error('A extensão Firefox 0.4.1 ainda aguarda o XPI assinado. A versão antiga não inclui os novos recursos.');
  return command==='browser_extension_diagnostics'?{connected:false,instances:[]} as any:'C:/extension';
 });
 render(<BrowserIntegrationWizard onClose={()=>{}}/>);
 fireEvent.click(screen.getByRole('button',{name:/Firefox/}));
 expect(screen.queryByRole('alert')).toBeNull();expect(screen.queryByText(/O pacote do Firefox aguarda assinatura/)).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Continuar'}));
 await waitFor(()=>expect(screen.getByRole('button',{name:/Informações sobre o pacote/}).getAttribute('data-tooltip')).toContain('aguarda assinatura'));
 expect(screen.queryByRole('alert')).toBeNull();expect(screen.queryByRole('button',{name:'Instalar no Firefox'})).toBeNull();expect(screen.getByRole('button',{name:/Arrastar XPI/}).hasAttribute('disabled')).toBe(true);
});
it('shows received sends per profile and returns to connections',async()=>{
 render(<BrowserIntegrationWizard onClose={()=>{}}/>);
 await screen.findByText('Escolha seu navegador');
 vi.mocked(invoke).mockResolvedValueOnce([
   {peer:'a:12345678',browser:'Brave',source:'example.org',name:'test.zip',sent:123,total:1},
   {peer:'b:abcdef12',browser:'Firefox',source:'example.org',name:'test.pdf',sent:120,total:1}
 ]);
 fireEvent.click(screen.getByRole('button',{name:'Histórico'}));
 expect(await screen.findByText('2 envios recebidos')).toBeTruthy();
 expect(screen.getByText('test.zip')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:/Firefox/}));
 expect(screen.getByText('test.pdf')).toBeTruthy();
 expect(screen.queryByText('test.zip')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Voltar às conexões'}));
 expect(screen.getByText('Escolha seu navegador')).toBeTruthy();
});
