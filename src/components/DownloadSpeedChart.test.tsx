import {render,screen,waitFor,cleanup,fireEvent} from "@testing-library/react";
import {afterEach,it,expect,vi} from "vitest";
vi.mock('../services/speedHistory',async importOriginal=>({...await importOriginal<typeof import('../services/speedHistory')>(),readSpeedMonth:vi.fn(async()=>[{id:'one',points:[{time:0,speed:100,progress:0},{time:2000,speed:200,progress:50},{time:4000,speed:150,progress:100}]}]),listSpeedMonths:vi.fn(async()=>[])}));
import {DownloadSpeedChart} from './DownloadSpeedChart';
afterEach(cleanup);
it('compares by actual percentage instead of stretching wall clock timestamps',async()=>{
 const {container}=render(<DownloadSpeedChart tasks={[]}/>);
 await waitFor(()=>expect(screen.getByRole('img')).toBeTruthy());
 expect(screen.getByText('0%')).toBeTruthy();expect(screen.getByText('100%')).toBeTruthy();expect(container.querySelector('svg[role=img] path')?.getAttribute('d')).toContain('780,');
 expect(screen.getByText(/peso igual por download/)).toBeTruthy();
});

it('recalculates the golden average as new downloads and samples arrive without clearing the chart',async()=>{
 vi.useFakeTimers();
 try{
  const {readSpeedMonth}=await import('../services/speedHistory');
  const {act}=await import('@testing-library/react');
  const {container,unmount}=render(<DownloadSpeedChart tasks={[]}/>);
  await act(async()=>{await Promise.resolve();});
  const golden=()=>container.querySelector('path[stroke="#d8ad52"]')?.getAttribute('d');
  const before=golden();expect(before).toBeTruthy();
  vi.mocked(readSpeedMonth).mockResolvedValueOnce([
   {id:'one',points:[{time:0,speed:100,progress:0},{time:2000,speed:200,progress:50},{time:4000,speed:150,progress:100}]},
   {id:'two',points:[{time:0,speed:900,progress:0},{time:2000,speed:800,progress:50}]}
  ]);
  await act(async()=>{await vi.advanceTimersByTimeAsync(5000);});
  expect(golden()).not.toBe(before);expect(container.querySelector('svg[role="img"]')).toBeTruthy();
  unmount();
 }finally{vi.useRealTimers();}
});

it('filters files by name and only recalculates the mean after applying',async()=>{
 const {readSpeedMonth}=await import('../services/speedHistory');
 vi.mocked(readSpeedMonth).mockResolvedValueOnce([
  {id:'a',fileName:'song.mp3',points:[{time:0,speed:50,progress:0}]},
  {id:'b',fileName:'movie.mp4',points:[{time:0,speed:150,progress:0}]}
 ]);
 const {container}=render(<DownloadSpeedChart tasks={[]}/>);
 const open=await screen.findByRole('button',{name:'Selecionar downloads'});
 const dialog=container.querySelector('dialog')!;
 dialog.showModal=()=>dialog.setAttribute('open','');
 dialog.close=()=>dialog.removeAttribute('open');
 const select=()=>{
  fireEvent.click(open);
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'mp4'}});
  expect(screen.getAllByRole('checkbox')).toHaveLength(1);
  fireEvent.click(screen.getByRole('checkbox'));
 };
 select();
 fireEvent.click(screen.getByText('Cancelar'));
 expect(screen.getByText('2 de 2 downloads com medições')).toBeTruthy();
 select();
 fireEvent.click(screen.getByText('Aplicar seleção'));
 expect(screen.getByText('1 de 2 downloads com medições')).toBeTruthy();
 expect(screen.getByText('50 B/s')).toBeTruthy();
});

it('tracks the fifth download independently of the average and follows the pointer',async()=>{
 const {readSpeedMonth}=await import('../services/speedHistory');
 vi.mocked(readSpeedMonth).mockResolvedValueOnce(Array.from({length:5},(_,i)=>({
  id:String(i),fileName:'Game '+i+'.zip',
  points:[{time:0,progress:0,speed:100+i},{time:2000,progress:100,speed:200+i}]
 })));
 render(<DownloadSpeedChart tasks={[]}/>);
 fireEvent.click(await screen.findByRole('button',{name:'Por download'}));
 fireEvent.click(screen.getByRole('button',{name:'Game 4.zip'}));
 expect(screen.getByText('100% · 204 B/s')).toBeTruthy();
 const chart=screen.getByRole('img');
 Object.defineProperty(chart,'getScreenCTM',{value:()=>({a:1,e:0})});
 fireEvent(chart,new MouseEvent('pointermove',{bubbles:true,clientX:72}));
 expect(screen.getByText('0% · 104 B/s')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Média da seleção'}));
 fireEvent(chart,new MouseEvent('pointermove',{bubbles:true,clientX:72}));
 expect(screen.getByText('0% · 102 B/s')).toBeTruthy();
});
