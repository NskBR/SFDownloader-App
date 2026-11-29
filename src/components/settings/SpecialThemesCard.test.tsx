import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {afterEach,it,expect,vi} from 'vitest';
import {SpecialThemesCard} from './SpecialThemesCard';
afterEach(cleanup);
it('previews without saving, restores on cancel, and only commits on apply',()=>{
 Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:function(this:HTMLDialogElement){this.setAttribute('open','');}});
 const preview=vi.fn(),apply=vi.fn(),cancel=vi.fn();
 render(<SpecialThemesCard onPreview={preview} onApply={apply} onCancel={cancel}/>);
 fireEvent.click(screen.getByRole('button',{name:'Clássico 98'}));
 expect(preview).toHaveBeenLastCalledWith('classic98');expect(apply).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'Cancelar'}));expect(cancel).toHaveBeenCalledTimes(1);
 fireEvent.click(screen.getByRole('button',{name:'Clássico 98'}));
 fireEvent.click(screen.getByRole('button',{name:'Aplicar tema'}));expect(apply).toHaveBeenCalledWith('classic98');expect(cancel).toHaveBeenCalledTimes(1);
});
