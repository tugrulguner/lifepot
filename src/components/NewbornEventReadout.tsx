import type { BondFrame } from "@/game/bond-contract";
import { GRID_SIZE } from "@/game/world";
import { cellOf, type NewbornFollow } from "@/game/bond-newborn-follow";
import styles from "./BondMutationFamily.module.css";

function energyAt(frame: BondFrame, organismId: number): number | undefined {
  const cell = cellOf(frame, organismId);
  return cell < 0 ? undefined : frame.world.energy[cell];
}

function amount(value: number | undefined, digits = 1): string {
  return value === undefined ? "—" : value.toFixed(digits);
}

export default function NewbornEventReadout({ follow, previous }: { follow: NewbornFollow; previous?: BondFrame }) {
  const frame = follow.frame;
  const energy = energyAt(frame, follow.organismId);
  const previousEnergy = previous?.world.generation === frame.world.generation - 1 ? energyAt(previous, follow.organismId) : undefined;
  const delta = previousEnergy === undefined || energy === undefined ? undefined : energy - previousEnergy;
  // Only expand precision when a real change would otherwise look like a tie.
  const digits = delta !== undefined && delta !== 0 && amount(previousEnergy) === amount(energy) ? 2 : 1;
  const before = amount(previousEnergy, digits);
  const current = amount(energy, digits);
  const feeding = frame.world.events.find(event => event.kind === "feeding" && event.organismId === follow.organismId && event.generation === frame.world.generation);
  const death = frame.world.events.find(event => event.kind === "death" && event.organismId === follow.organismId && event.generation === frame.world.generation);
  const division = frame.world.events.find(event => event.kind === "birth" && event.parentId === follow.organismId && event.generation === frame.world.generation);
  const parentCell = division ? cellOf(frame, follow.organismId) : -1;
  const newbornCell = division?.at ?? -1;
  const cellLabel = (cell: number) => cell < 0 ? "unavailable" : `${cell} (${cell % GRID_SIZE}, ${Math.floor(cell / GRID_SIZE)})`;
  return <div className={styles.eventReadout} aria-label="Native newborn event readout">
    <div className={styles.energyReadout} aria-live="polite">
      {death ? <>
        <span>Last stored energy <strong>{amount(previousEnergy)}</strong></span>
        <span>Energy at death <strong>{amount(death.energy)}</strong></span>
      </> : <><span>Stored energy</span><strong>{current}</strong></>}
      {delta !== undefined && <span className={delta >= 0 ? styles.energyUp : styles.energyDown}>
        <b aria-hidden="true">{delta === 0 ? "→" : delta > 0 ? "↑" : "↓"}</b> {delta !== 0 && before === current
          ? `${delta > 0 ? "Up" : "Down"} by less than 0.01`
          : `${before} → ${current}`}
      </span>}
    </div>
    {feeding && <div className={styles.feedingCue}>
      <i aria-hidden="true">›•</i><span>{feeding.source === "prey" ? "Prey" : "Resource"} feeding event · cell {feeding.at} ({feeding.at % GRID_SIZE}, {Math.floor(feeding.at / GRID_SIZE)})</span>
    </div>}
    {division && <div className={styles.divisionCue}>
      <div><span className={styles.parentShape} aria-hidden="true">◇</span><span>Parent #{follow.organismId} · cell {cellLabel(parentCell)}</span></div>
      <div><span className={styles.newbornShape} aria-hidden="true">✦</span><span>Newborn #{division.organismId} · cell {cellLabel(newbornCell)}</span></div>
    </div>}
    <details className={styles.followDetails}>
      <summary>How to read this follow</summary>
      <p>The gold ring tracks the newborn. The dashed square marks the same place in the other history. Green flecks show local food stock, not individual food items. The × marks a recorded death. Feeding is an event at a site, not proof of a net energy gain. Arrows compare stored energy while the organism is alive in both generations. Energy at death comes from the death record. Birth and death cues describe only events recorded in the displayed generation.</p>
    </details>
  </div>;
}
