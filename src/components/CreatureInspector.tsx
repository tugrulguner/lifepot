import type { SimulationState } from "@/game/world";
import { inspectCell, inheritedTraitComparison, lineageCells } from "@/game/inspection";
import { roleColor } from "@/game/world-presentation";
import OrganismArtwork from "./OrganismArtwork";

import type { RunEvidence } from "@/game/run-evidence";

type Props = { readout?: React.ReactNode; historical?: boolean; evidence?: RunEvidence | null; state: SimulationState; index: number | null; followed: number | null; onFollow: (lineage: number | null) => void; onClear: () => void; onPick: () => void; complete?: boolean | null };
export function CreatureInspector({ readout, state, evidence, index, followed, onFollow, onClear, onPick, complete = false, historical = false }: Props) {
  const cell = index === null ? null : inspectCell(state, index);
  const living = lineageCells(state, followed);
  const family = cell?.occupied ? lineageCells(state, cell.lineage) : [];
  const inheritance = cell?.occupied && !historical ? inheritedTraitComparison(state, cell.index) : null;
  return <section id={historical ? "recorded-creature-inspector" : "creature-inspector"} className="creature-inspector" aria-label={historical ? "Historical creature inspector" : "Creature inspector"}>
    {readout}
    <header><div><p className="eyebrow">FIELD NOTES</p><h2>{complete ? "Keep exploring this world" : "Meet an organism"}</h2>{!complete && index === null && followed === null && <p>Inspect one, then follow its family.</p>}</div><button onClick={onPick}>Inspect a living organism</button></header>
    {evidence && <section className="extinction-milestones" aria-label="Observed extinction milestones" aria-live="polite" aria-relevant="additions">
      {(evidence.firstExtinction.length > 0 || evidence.lineageExtinction.length > 0) && <><h3>Observed extinction milestones</h3>
      <ul>
        {evidence.firstExtinction.map(item => <li key={`species-${item.speciesId}`}>Species {item.speciesId} first observed extinct at generation {item.generation}</li>)}
        {evidence.lineageExtinction.map(item => <li key={`lineage-${item.lineage}`}>Founder lineage #{item.lineage} first observed extinct at generation {item.generation}</li>)}
      </ul></>}
    </section>}
    {!cell ? <p>{historical ? "Inspect a creature in this recorded frame. A family pin here highlights only this historical scene; it does not change your current world." : "Tap a creature to pause and inspect it. Pin its founder lineage, then resume to watch its family spread or disappear. Resuming clears the cell inspection; your lineage pin stays."}</p> : <>
      {cell.occupied && <div className="organism-portrait">
        <svg viewBox="0 0 100 100" role="img" aria-label={`${cell.species?.role ?? "unknown"} role symbol`}>
          <circle cx="50" cy="50" r="44" fill="none" stroke={followed === cell.lineage ? "#ffd36a" : "#496b57"} strokeDasharray={followed === cell.lineage ? "5 4" : undefined}/>
          <OrganismArtwork variant={state.organismId[cell.index]} role={cell.species?.role} color={roleColor(cell.species?.role, cell.species?.id ?? "")} />
        </svg>
        <div><strong>Organism #{state.organismId[index!]}</strong><p>Symbol shows feeding role, not biological anatomy.</p><meter aria-label="Organism energy" min={0} max={255} value={cell.energy}/></div>
      </div>}
      {cell.occupied && <section className="organism-family-summary" aria-label="Organism and family summary"><strong>Species {cell.species?.id ?? "?"} · {cell.species?.role ?? "unknown role"} · founder lineage #{cell.lineage}</strong><span>Energy {cell.energy.toFixed(1)} / 255 · Age {cell.age} ticks</span><span>{family.length} living family {family.length === 1 ? "member" : "members"}</span></section>}
      <h3>{cell.occupied ? `Species ${cell.species?.id ?? "?"} · ${cell.species?.role ?? "unknown role"}` : "Empty cell"} <small>({index! % 50}, {Math.floor(index! / 50)})</small></h3>
      {cell.occupied && <button onClick={() => onFollow(cell.lineage)}>Follow founder lineage #{cell.lineage}</button>}
      <details className="organism-details" key={state.organismId[index!] || `empty-${index}`}>
      <summary>Detailed organism inspection</summary>
      {cell.occupied ? <>
        <dl className="creature-facts"><div><dt>Organism</dt><dd>#{state.organismId[index!]}</dd></div><div><dt>Parent</dt><dd>{state.parentId[index!] ? `#${state.parentId[index!]}` : "Founder"}</dd></div><div><dt>Energy</dt><dd>{cell.energy.toFixed(1)} / 255</dd></div><div><dt>Age</dt><dd>{cell.age} ticks</dd></div><div><dt>Inherited generation</dt><dd>{cell.generation} · founders = 0</dd></div><div><dt>Founder lineage</dt><dd>#{cell.lineage}</dd></div><div><dt>Diet allowed by graph</dt><dd>{cell.diet.join("; ") || "No feeding path"}</dd></div><div><dt>Inherited strategy</dt><dd>{cell.strategy.replaceAll("_", " ")}</dd></div><div><dt>Within-species rule</dt><dd>{cell.species?.selfInteraction}</dd></div><div><dt>Heritable variant</dt><dd>#{cell.variant} · not a new species</dd></div></dl>
        <div className="creature-traits">{cell.traits.map(trait => <label key={trait.label}>{trait.label}<meter min={0} max={255} value={trait.value}/><span>{trait.value}</span></label>)}</div>
        {!historical && <section aria-label="Inherited trait comparison"><h4>Inherited traits · living parent</h4>{!inheritance || inheritance.differences === null ? <p>{inheritance?.parentId ? `Parent #${inheritance.parentId} is not present in this live world; parent trait evidence is unavailable.` : "No identifiable parent trait evidence is available for this organism."}</p> : inheritance.differences.length ? <><p>Compared with living parent #{inheritance.parentId}. These inherited engine values are separate from energy, age, and later condition.</p><ul>{inheritance.differences.map(item => <li key={item.label}>{item.label}: parent {item.parentValue} → offspring {item.childValue} ({item.delta > 0 ? "+" : ""}{item.delta})</li>)}</ul></> : <p>Compared with living parent #{inheritance.parentId}: no measured inherited trait differences.</p>}</section>}
      </> : <p>No organism at this position. An empty cell alone does not tell us whether its former occupant moved or died.</p>}
      <p>Observed this tick: {state.events.filter(e=>e.organismId===state.organismId[index!]).map(e=>`${e.kind}${e.source ? ` (${e.source})` : ""}: ${e.energy.toFixed(1)} energy`).join("; ") || "No recorded feeding or birth"}</p>
      <p>Local nutrients: {cell.resources} / 255 · local hazard: {cell.hazard} / 255</p>
      </details>
      <button onClick={onClear}>Clear inspection</button>
    </>}
    {followed !== null && <div className="lineage-follow" role="status"><strong>Following founder lineage #{followed}</strong><p>{living.length ? `${living.length} living family members highlighted in gold (including any surviving founder).` : "No living family members remain. This lineage is extinct; it will not be restored."}</p><button onClick={() => onFollow(null)}>Stop following</button></div>}
    <p className="inspection-note">Traits are inherited engine values on a 0–255 scale, not measured biological units. Species are graph roles; variants are bounded heritable trait changes.</p>
  </section>;
}
