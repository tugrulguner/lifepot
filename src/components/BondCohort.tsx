"use client";

import { useEffect, useRef, useState } from "react";
import { createBondHabitat, stepBondHabitat } from "@/game/bond-habitat";
import type { BondFood, BondFrame, BondMode } from "@/game/bond-contract";
import records from "../../research/bond-cohort-outcomes.json";
import styles from "./BondStudy.module.css";

type CohortGroup = {
  ids: number[];
  meanPropensity: number;
  size: number;
  viableDaughters: number;
  status: string;
};
type CohortRow = {
  seed: number;
  mode: BondMode;
  food: BondFood;
  groups: CohortGroup[];
  eligiblePairs: number;
  concordant: number;
  discordant: number;
  ties: number;
  score: number | null;
  solitaryAtEnrollment: number;
  finalPopulation: number;
};
export function formatMeanPropensity(value: number) {
  return `${new Intl.NumberFormat("en", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value)} of 255`;
}

export function describeCohortStatus(status: string) {
  const labels: Record<string, string> = {
    confirmed: "direct daughter output confirmed",
    "confirmed-with-zero-or-censored-pieces": "split confirmed; some daughter pieces had no confirmed output by the horizon",
    "partition-unconfirmed": "split observed, but daughter output did not meet confirmation criteria",
    partitioned: "split observed; outcome follow-up pending",
    following: "still connected at the last observation",
    dissolved: "reduced to one cell",
    fused: "joined with another component",
    lost: "source component was lost",
    horizon: "remained connected through the observation horizon",
    terminated: "follow-up ended before the planned horizon",
    "censored-gap": "follow-up interrupted by a missing generation",
  };
  return labels[status] ?? status.replaceAll("-", " ");
}

function scoreSummary(row: CohortRow) {
  if (row.score === null) return "Unavailable—not zero; there were no eligible pairs to compare.";
  const score = `${row.score > 0 ? "+" : ""}${row.score.toFixed(3)}`;
  const points = `${row.score > 0 ? "+" : ""}${(row.score * 100).toFixed(1)} percentage points`;
  const direction = row.score > 0
    ? "higher-propensity groups had more confirmed direct daughters more often"
    : row.score < 0
      ? "higher-propensity groups had fewer confirmed direct daughters more often"
      : "concordant and discordant outcomes balanced with no net direction";
  return `${score} (${points} net concordance): ${direction}.`;
}

type Visit = (frame: BondFrame, ids: number[], row: CohortRow, group: CohortGroup | null) => void;
const cohortRows = (records as { rows: CohortRow[] }).rows;

export default function BondCohort({ currentIntent, onVisit }: { currentIntent: () => number; onVisit: Visit }) {
  const [rowIndex, setRowIndex] = useState(0);
  const [groupIndex, setGroupIndex] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const row = cohortRows[rowIndex];
  const group = groupIndex < 0 ? null : row?.groups[groupIndex] ?? null;
  const isCurrent = (token: number) => active.current && token === currentIntent();

  async function inspect() {
    if (!row || busy) return;
    const token = currentIntent();
    setBusy(true); setError("");
    try {
      let frame = createBondHabitat(row.seed, row.mode, row.food);
      while (frame.world.generation < 90 && frame.world.outcome === "running") {
        frame = stepBondHabitat(frame);
        if (frame.world.generation % 12 === 0) {
          await new Promise<void>(resolve => window.setTimeout(resolve, 0));
          if (!isCurrent(token)) return;
        }
      }
      if (!isCurrent(token)) return;
      if (frame.world.generation !== 90) throw new Error("Generation 90 is not reachable in this recorded world.");
      const ids = group?.ids ?? [];
      const livingIds = new Set(frame.world.organismId.filter((id, at) => id !== 0 && frame.world.occupied[at] === 1));
      if (ids.some(id => !livingIds.has(id))) throw new Error("A recorded member is not alive in the reconstructed generation-90 world.");
      onVisit(frame, ids, row, group);
    } catch {
      if (isCurrent(token)) setError("This recorded world could not be reconstructed; the current world was left unchanged.");
    } finally {
      if (active.current) setBusy(false);
    }
  }

  if (!row) return <section className={styles.cohort} aria-label="Recorded generation-90 cohort"><h2>Generation-90 cohort</h2><p>No recorded cohort rows are available.</p></section>;
  const recordedGroup = group ? `Group · ${group.size} members · mean propensity ${formatMeanPropensity(group.meanPropensity)} · ${group.viableDaughters} direct daughter pieces observed by the horizon · ${describeCohortStatus(group.status)}` : "No enrolled group selected; there is no group-level daughter output for this selection.";
  return <section className={styles.cohort} aria-label="Recorded generation-90 cohort">
    <h2>Recorded generation-90 cohort</h2>
    <p>Choose an actual recorded world and enrolled group, then open its generation-90 snapshot on the native board. The cohort and later outcomes below are recorded through the study horizon; they are not live predictions.</p>
    <div className={styles.cohortControls}>
      <label>Recorded world<select aria-label="Recorded world" value={rowIndex} disabled={busy} onChange={event => { setRowIndex(Number(event.target.value)); setGroupIndex(-1); }}>
        {cohortRows.map((item, index) => <option key={`${item.seed}-${item.mode}-${item.food}-${index}`} value={index}>Seed {item.seed} · {item.mode} · {item.food} · {item.groups.length} enrolled groups</option>)}
      </select></label>
      <label>Enrolled group<select aria-label="Enrolled group" value={groupIndex} disabled={busy} onChange={event => setGroupIndex(Number(event.target.value))}>
        <option value={-1}>No group · {row.solitaryAtEnrollment} solitary cells at enrollment</option>
        {row.groups.map((item, index) => <option key={`${item.ids.join("-")}-${index}`} value={index}>Group {index + 1} · {item.size} members · mean propensity {formatMeanPropensity(item.meanPropensity)} · {item.viableDaughters} direct daughters observed</option>)}
      </select></label>
      <button type="button" disabled={busy} onClick={inspect}>{busy ? "Reconstructing generation 90…" : "Inspect at generation 90"}</button>
    </div>
    <div className={styles.cohortFacts} aria-live="polite">
      <p><strong>Recorded enrollment:</strong> {row.groups.length} groups · {row.solitaryAtEnrollment} solitary cells.</p>
      <p><strong>Recorded group outcome:</strong> {recordedGroup}</p>
      <p><strong>Within-world comparison:</strong> {row.score === null ? scoreSummary(row) : `Net pairwise score ${scoreSummary(row)}`} {row.eligiblePairs} eligible pairs · {row.concordant} concordant · {row.discordant} discordant · {row.ties} tied. Positive means higher-propensity groups aligned with more direct daughters; negative means the reverse. Ties remain in the denominator.</p>
      <p><strong>Endpoint:</strong> final population {row.finalPopulation}. Only the qualifying direct daughter pieces of enrolled groups count as group output. Ordinary native births are not credited as cohort daughters; this record does not separately attribute their count.</p>
      <p className={styles.cohortNote}>The board shows current native events at its displayed generation. Later recorded daughter counts/statuses are retrospective observations through the horizon, not events occurring on the board.</p>
      {error && <p role="status">{error}</p>}
    </div>
  </section>;
}
