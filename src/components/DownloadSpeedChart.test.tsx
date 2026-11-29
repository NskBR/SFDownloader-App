import {render,screen,waitFor,cleanup} from "@testing-library/react";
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
