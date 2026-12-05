import { expect, it } from 'vitest';
import { largestBondedComponent } from './exchange-component';
const edge = (parent:number,daughter:number) => ({parent,daughter,formedAt:1});
it('counts members of a connected component, not all connected cells or individual bonds', () => {
  expect(largestBondedComponent([])).toBe(0);
  expect(largestBondedComponent([edge(32,19),edge(1,3),edge(2,5),edge(1,2)])).toBe(4);
});
