import {fireEvent,render,screen,cleanup} from '@testing-library/react';
import {afterEach,beforeEach,it,expect,vi} from 'vitest';
import {RgbThemeDialog} from './RgbThemeDialog';
vi.mock('../icons',()=>({X:()=>null,Plus:()=>null,Trash2:()=>null}));
beforeEach(()=>{HTMLDialogElement.prototype.showModal=vi.fn(function(this:HTMLDialogElement){this.setAttribute('open','');});});
afterEach(cleanup);
it('previews RGB changes without saving and restores on dismissal',()=>{
  const preview=vi.fn(),restore=vi.fn(),apply=vi.fn();
  const view=render(<RgbThemeDialog config={undefined} profiles={[]} onApply={apply} onClose={vi.fn()} onPreview={preview} onCancelPreview={restore}/>);
  fireEvent.change(screen.getByRole('slider',{name:'Velocidade do RGB'}),{target:{value:'54'}});
  expect(preview.mock.lastCall?.[0].duration).toBe(6);
  fireEvent.change(screen.getByRole('slider',{name:'Velocidade do RGB'}),{target:{value:'59'}});
  expect(preview.mock.lastCall?.[0].duration).toBe(1);
  expect(apply).not.toHaveBeenCalled();
  view.unmount();expect(restore).toHaveBeenCalledOnce();
});
it('does not restore the previous RGB after applying',()=>{
  const restore=vi.fn(),apply=vi.fn();
  const view=render(<RgbThemeDialog config={undefined} profiles={[]} onApply={apply} onClose={vi.fn()} onCancelPreview={restore}/>);
  fireEvent.click(screen.getByRole('button',{name:'Aplicar e salvar'}));
  view.unmount();expect(apply).toHaveBeenCalledOnce();expect(restore).not.toHaveBeenCalled();
});
it('saves a named profile with its configured cycle and applies it explicitly',()=>{
  const apply=vi.fn(),close=vi.fn();
  render(<RgbThemeDialog config={undefined} profiles={[]} onApply={apply} onClose={close}/>);
  fireEvent.change(screen.getByLabelText('Nome do perfil RGB'),{target:{value:'Meu perfil'}});
  fireEvent.change(screen.getByRole('slider',{name:'Velocidade do RGB'}),{target:{value:'24'}});
  fireEvent.click(screen.getByRole('button',{name:'Salvar perfil'}));
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Aplicar e salvar'}));
  expect(apply.mock.calls[0][0].duration).toBe(36);
  expect(apply.mock.calls[0][1][0]).toMatchObject({name:'Meu perfil',config:{duration:36}});
  expect(close).toHaveBeenCalledOnce();
});
it('loads an existing profile into the editor without overwriting settings on cancel',()=>{
  const apply=vi.fn(),close=vi.fn();
  render(<RgbThemeDialog config={undefined} profiles={[{name:'Lento',config:{colors:['#ff0000','#00ff00'],duration:60,angle:90,reverse:true}}]} onApply={apply} onClose={close}/>);
  fireEvent.click(screen.getByRole('button',{name:'Lento'}));
  expect(screen.getAllByRole('slider')).toHaveLength(2);
  expect(screen.getByRole('slider',{name:'Velocidade do RGB'}).getAttribute('aria-valuetext')).toBe('60 segundos por ciclo');
  expect((screen.getByRole('switch') as HTMLInputElement).checked).toBe(true);
  fireEvent.click(screen.getByRole('button',{name:'Cancelar'}));
  expect(apply).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalledOnce();
});

it('combines rapid color changes into one app preview',()=>{
  vi.useFakeTimers();
  try {
    const preview=vi.fn();
    render(<RgbThemeDialog config={undefined} profiles={[]} onApply={vi.fn()} onClose={vi.fn()} onPreview={preview}/>);
    preview.mockClear();
    const color=screen.getByLabelText('Cor 1');
    for(const value of ['#999999','#112233']) fireEvent.change(color,{target:{value}});
    expect(screen.getByText('Cor 1 · #112233')).toBeTruthy();
    expect(preview).not.toHaveBeenCalled();
    vi.advanceTimersByTime(151);
    expect(preview).toHaveBeenCalledOnce();
    expect(preview.mock.calls[0][0].colors[0]).toBe('#112233');
  } finally {vi.useRealTimers();}
});
