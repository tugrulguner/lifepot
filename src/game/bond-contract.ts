import type { SimulationState } from './world';

/** An opt-in rule experiment, never a ca-9 replay or adaptive decision. */
export const BOND_RULE_VERSION = 'lifepot-bonds-1' as const;
export type BondMode = 'off' | 'inherited' | 'fixed';
export type BondFood = 'scarce' | 'rich';
/** Endpoints are stable organism IDs, never board indices. */
export type DaughterBond = { parent: number; daughter: number; formedAt: number };
export type BondFrame = {
  version: typeof BOND_RULE_VERSION;
  world: SimulationState;
  mode: BondMode;
  food: BondFood;
  bonds: readonly DaughterBond[];
  propensity: ReadonlyMap<number, number>;
  formed: readonly DaughterBond[];
  broken: readonly { bond: DaughterBond; reason: 'loss' | 'release' }[];
};
