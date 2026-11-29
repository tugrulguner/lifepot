// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { createSimulation } from '@/game/world';
import { defaultConfig } from '@/game/setup';
import { EnvironmentReadout } from './EnvironmentReadout';
import { accumulateResourceFlow } from '@/game/resource-flow-interval';

afterEach(cleanup);
it('compares recorded food at stable boundaries, including the final partial interval', () => {
  const state = createSimulation({ seed: 7, config: defaultConfig() });
  state.generation = 8;
  state.history = [1000, 1600, 1400].map((resources,i) => ({ ...state.history[0], generation: [0,6,8][i], resources }));
  state.events = [
    { kind: 'feeding', source: 'resource', generation: 7, organismId: 1, at: 0, energy: 8 },
    { kind: 'feeding', source: 'prey', generation: 8, organismId: 1, at: 0, energy: 8 },
    { kind: 'feeding', source: 'resource', generation: 3, organismId: 1, at: 0, energy: 8 },
  ];
  const { rerender } = render(<EnvironmentReadout state={state} showHazards={true}/>);
  const note = screen.getByRole('note', {name:'Habitat readout'});
  expect(note).toHaveTextContent('World food: up 600 units · Last interval: Gen 0–6');
  expect(note).not.toHaveTextContent(/feeding event/);
  expect(note).toHaveTextContent('Possible mechanism, not measured here: food can regrow each generation and organisms can consume it when feeding.');
  expect(note).toHaveTextContent('Low');
  expect(note).toHaveTextContent('Rich');
  expect(note).toHaveTextContent('Pale warm sediment → green beds');
  expect(note).toHaveTextContent('Hazard · coral hatching shown');
  expect(note).not.toHaveAttribute('aria-live');
  state.outcome = 'surviving';
  rerender(<EnvironmentReadout state={state} showHazards={false}/>);
  expect(note).toHaveTextContent('World food: down 200 units · Last interval: Gen 6–8');
  expect(note).not.toHaveTextContent(/feeding event/);
  expect(note).toHaveTextContent('Hazard · coral hatching off');
  state.history[2].resources = 1600;
  rerender(<EnvironmentReadout state={state} showHazards={false}/>);
  expect(note).toHaveTextContent('the same at both readings');
  state.history = [];
  rerender(<EnvironmentReadout state={state} showHazards={false}/>);
  expect(note).toHaveTextContent('Waiting for two recorded food measurements');
});
it('accumulates complete contiguous selected-cell intervals without retaining per-generation rows', () => {
 const state=createSimulation({seed:3,config:defaultConfig()}); state.generation=12;
 const trackFood={active:true,selection:{index:0,generation:0,food:10},current:10,delta:0,toggle:()=>{}};
 let interval: import('@/game/resource-flow-interval').ResourceFlowInterval | null = null;
 for(let generation=1;generation<=12;generation++) interval=accumulateResourceFlow(interval,{cell:0,generation,before:10,after:10,categories:{regrowth:2,basalConsumption:-1},cappedStockRemoval:generation===12?1:0,unrealizedGrowth:5,netWrites:0,reconciled:true});
 const {rerender}=render(<EnvironmentReadout state={state} showHazards={false} trackFood={trackFood} accounting={interval}/>);
 expect(screen.getByLabelText('Food since selection')).toHaveTextContent('Food since selection, Gen 0–12: grew 24.0, eaten 12.0, cap removed 1.0 units.');
 expect(screen.getByText('Unused growth blocked by the cap is excluded from this balance.')).toBeInTheDocument();
 const gap=accumulateResourceFlow(interval,{cell:0,generation:14,before:10,after:11,categories:{regrowth:1,basalConsumption:0},cappedStockRemoval:0,unrealizedGrowth:0,netWrites:1,reconciled:true});
 rerender(<EnvironmentReadout state={{...state,generation:14} as typeof state} showHazards={false} trackFood={trackFood} accounting={gap}/>);
 expect(screen.getByLabelText('Food since selection')).toHaveTextContent('Gen 13–14: grew 1.0, eaten 0.0 units.');
});
