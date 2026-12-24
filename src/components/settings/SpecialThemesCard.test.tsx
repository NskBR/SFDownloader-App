import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {afterEach,it,expect,vi} from 'vitest';
import {SpecialThemesCard} from './SpecialThemesCard';
afterEach(cleanup);
it('applies Classic 98 immediately without opening a dialog',()=>{
 const apply=vi.fn();
 render(<SpecialThemesCard onApply={apply}/>);
 fireEvent.click(screen.getByRole('button',{name:'Clássico 98'}));
 expect(apply).toHaveBeenCalledTimes(1);
 expect(screen.queryByRole('dialog')).toBeNull();
});
