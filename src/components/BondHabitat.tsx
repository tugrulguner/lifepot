"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { createBondHabitat, stepBondHabitat } from "@/game/bond-habitat";
import type { BondFood, BondFrame, BondMode } from "@/game/bond-contract";
import { bondSegment, familyIds, indexOrganisms } from "@/game/bond-geometry";
import { GRID_SIZE } from "@/game/world";
import { roleColor } from "@/game/world-presentation";
import { microscopicSprite, paintResourceField } from "@/game/microscopic-renderer";
import BondStudy from "./BondStudy";
import BondCohort, { describeCohortStatus, formatMeanPropensity } from "./BondCohort";
import { createMutationFork, mutationBirths } from "@/game/bond-mutation";
import type { MutationBirth, MutationFork } from "@/game/bond-mutation";
import BondMutationFamily from "./BondMutationFamily";
import styles from "./BondHabitat.module.css";

const SEED_DEFAULT = 1847;
const TICK_MS = 900;
function BondLens({ frame, selected, idToCell }: { frame: BondFrame; selected: number | null; idToCell: ReadonlyMap<number, number> }) {
  const bond = selected === null ? undefined : frame.bonds.find(edge => edge.parent === selected || edge.daughter === selected);
  if (!bond) return null;
  const segment = bondSegment(frame.world, bond, GRID_SIZE, idToCell); if (!segment) return null;
  const dx = segment.to[0] - segment.from[0], dy = segment.to[1] - segment.from[1];
  const x2 = 110 + dx * 38, y2 = 76 + dy * 38;
  const parentAt = idToCell.get(bond.parent) ?? -1, daughterAt = idToCell.get(bond.daughter) ?? -1;
  const parentCell = `${parentAt % GRID_SIZE}, ${Math.floor(parentAt / GRID_SIZE)}`, daughterCell = `${daughterAt % GRID_SIZE}, ${Math.floor(daughterAt / GRID_SIZE)}`;
  return <figure className={styles.lens} aria-label={`Local magnifier: organism ${bond.parent} bonded to daughter ${bond.daughter}`}>
    <figcaption>Bond detail · enlarged local cells <span>real IDs, not nearby guesses</span></figcaption>
    <svg viewBox="0 0 220 152" role="img" aria-label={`Magnified active bond from parent ${bond.parent} at ${parentCell} to daughter ${bond.daughter} at ${daughterCell}`}>
      <rect x="1" y="1" width="218" height="150" rx="8" fill="#e7f0ec" stroke="#bdcec6" />
      {Array.from({ length: 11 }, (_, i) => <g key={i} stroke="#cad9d2" strokeWidth=".7"><path d={`M${10 + i * 20} 10v132`} /><path d={`M10 ${10 + i * 13}h200`} /></g>)}
      <path d={`M110 76 L${x2} ${y2}`} stroke="#e36b00" strokeWidth="8" strokeLinecap="round" />
      <circle cx="110" cy="76" r="14" fill="#176354" stroke="white" strokeWidth="3" />
      <circle cx={x2} cy={y2} r="14" fill="#176abc" stroke="white" strokeWidth="3" />
      <text x="110" y="114" textAnchor="middle" fontSize="9" fill="#17231e">parent #{bond.parent}</text>
      <text x={x2} y={y2 + 27} textAnchor="middle" fontSize="9" fill="#17231e">daughter #{bond.daughter}</text>
    </svg>
    <small>Board cells: parent {parentCell} · daughter {daughterCell} · toroidal nearest path</small>
  </figure>;
}
function paint(canvas: HTMLCanvasElement, frame: BondFrame, focus: Set<number>, idToCell: ReadonlyMap<number, number>, mutationDaughter: number | null) {
  const rect = canvas.getBoundingClientRect(); if (rect.width < 10 || rect.height < 10) return;
  const dpr = Math.min(devicePixelRatio || 1, 2); canvas.width = rect.width * dpr; canvas.height = rect.height * dpr;
  const c = canvas.getContext("2d"); if (!c) return; c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = "#9baba4"; c.fillRect(0, 0, rect.width, rect.height);
  const pad = Math.max(10, Math.min(20, rect.width * .025)), cw = (rect.width - 2 * pad) / GRID_SIZE, ch = (rect.height - 2 * pad) / GRID_SIZE;
  paintResourceField(c, pad, cw, ch, rect.width, rect.height, frame.world.resources, frame.world.hazards, false, { x: 25, y: 25, span: 50 }, { reduceCosmeticGrain: true });
  for (let i = 0; i < frame.world.guild.length; i++) if (frame.world.guild[i]) {
    const id = frame.world.organismId[i], x = i % GRID_SIZE, y = Math.floor(i / GRID_SIZE), role = frame.world.config.rules?.species[frame.world.ruleSpecies[i] - 1]?.role;
    const color = roleColor(role, "bond"), pitch = Math.min(cw, ch), sprite = microscopicSprite(role, color, id % 12, pitch, 1);
    c.globalAlpha = focus.size && !focus.has(id) ? .25 : 1;
    if (sprite) c.drawImage(sprite, pad + (x + .5) * cw - pitch * .6, pad + (y + .5) * ch - pitch * .6, pitch * 1.2, pitch * 1.2);
    else { c.fillStyle = color; c.beginPath(); c.arc(pad + (x + .5) * cw, pad + (y + .5) * ch, Math.max(1.8, pitch * .42), 0, Math.PI * 2); c.fill(); }
  }
  // Overlay actual edges above glyphs; translated copies keep seam-crossing bonds short.
  c.save(); c.beginPath(); c.rect(pad, pad, rect.width - 2 * pad, rect.height - 2 * pad); c.clip();
  for (const bond of frame.bonds) {
    const segment = bondSegment(frame.world, bond, GRID_SIZE, idToCell); if (!segment) continue;
    c.strokeStyle = focus.has(bond.parent) || focus.has(bond.daughter) ? "#c2185b" : "#e36b00";
    c.lineWidth = Math.max(3, Math.min(cw, ch) * .55); c.lineCap = "round"; c.globalAlpha = .98;
    const xs = segment.wrapsX ? [-GRID_SIZE, 0, GRID_SIZE] : [0], ys = segment.wrapsY ? [-GRID_SIZE, 0, GRID_SIZE] : [0];
    for (const ox of xs) for (const oy of ys) {
      c.beginPath(); c.moveTo(pad + (segment.from[0] + ox) * cw, pad + (segment.from[1] + oy) * ch);
      c.lineTo(pad + (segment.to[0] + ox) * cw, pad + (segment.to[1] + oy) * ch); c.stroke();
    }
  }
  c.restore();
  if (mutationDaughter !== null) {
    const at = idToCell.get(mutationDaughter);
    if (at !== undefined) {
      const x = pad + (at % GRID_SIZE + .5) * cw, y = pad + (Math.floor(at / GRID_SIZE) + .5) * ch, radius = Math.max(7, Math.min(cw, ch) * .94);
      c.save(); c.strokeStyle = "#fff7d1"; c.lineWidth = Math.max(3, Math.min(cw, ch) * .42); c.beginPath(); c.arc(x, y, radius + 2, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = "#a94423"; c.lineWidth = Math.max(2, Math.min(cw, ch) * .26); c.beginPath(); c.arc(x, y, radius, 0, Math.PI * 2); c.stroke(); c.restore();
    }
  }
}
// The server can display the settings before React can apply a player's input.
const subscribeToHydration = () => () => {};

export default function BondHabitat() {
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [mode, setMode] = useState<BondMode>("inherited"), [food, setFood] = useState<BondFood>("rich"), [seedText, setSeedText] = useState(String(SEED_DEFAULT));
  const [frame, setFrame] = useState<BondFrame>(() => createBondHabitat(SEED_DEFAULT, "inherited", "rich"));
  const [runningSeed, setRunningSeed] = useState(SEED_DEFAULT);
  const [playing, setPlaying] = useState(false), [selected, setSelected] = useState<number | null>(null), [message, setMessage] = useState("Select an organism on the board to follow its connected bonds.");
  const [releasedIds, setReleasedIds] = useState<number[]>([]);
  const [cohortInspection, setCohortInspection] = useState<{ ids: number[]; label: string } | null>(null);
  const [mutationEvidence, setMutationEvidence] = useState<{ birth: MutationBirth; before: BondFrame } | null>(null);
  const [mutationFork, setMutationFork] = useState<MutationFork | null>(null);
  const [scanning, setScanning] = useState(false);
  const [pausedFrame, setPausedFrame] = useState<BondFrame | null>(null);
  const [mutationMarker, setMutationMarker] = useState<number | null>(null);
  const mutationCompareRef = useRef<HTMLButtonElement>(null);
  const markerTimer = useRef<number | null>(null);
  const habitatTimer = useRef<number | null>(null);
  const frameAtCompare = useRef<BondFrame | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const habitatIntent = useRef(0);
  const invalidateReplayIntent = () => { habitatIntent.current++; };
  const ended = frame.world.generation >= 180 || frame.world.outcome === "extinct";
  const comparing = mutationFork !== null && mutationEvidence !== null;
  const focus = useMemo(() => selected === null ? new Set<number>() : familyIds(selected, frame.bonds), [selected, frame.bonds]);
  const idToCell = useMemo(() => indexOrganisms(frame.world), [frame.world]);
  const advance = useCallback(() => {
    const next = stepBondHabitat(frame); if (next === frame) return;
    setFrame(next);
    const followedAtDivision = selected === null ? null : familyIds(selected, frame.bonds);
    const births = mutationBirths(frame, next).filter(birth => followedAtDivision === null || followedAtDivision.has(birth.parent));
    if (births.length) {
      setMutationEvidence({ before: frame, birth: births[0] });
      setMutationMarker(births[0].daughter);
      if (markerTimer.current !== null) window.clearTimeout(markerTimer.current);
      markerTimer.current = window.setTimeout(() => setMutationMarker(null), 2400);
      if (scanning) { setPlaying(false); setScanning(false); }
      setMessage(`Historical observation · inherited change at generation ${births[0].generation}, daughter ${births[0].daughter}.`);
    }
    const released = next.broken.filter(e => e.reason === "release").flatMap(e => [e.bond.parent, e.bond.daughter]);
    if (released.length) setReleasedIds(previous => [...new Set([...previous, ...released])].slice(-16));
    const selectedAt = selected === null ? -1 : next.world.organismId.findIndex((id, at) => id === selected && next.world.occupied[at] === 1);
    if (selected !== null && selectedAt < 0) { setSelected(null); setMessage(`Organism ${selected} was lost; follow cleared.`); }
    const events = [...next.broken.slice(0, 3).map(e => `Bond ${e.reason}: ${e.bond.parent} → ${e.bond.daughter}.`), ...next.formed.slice(0, 3).map(b => `Bond formed: ${b.parent} → ${b.daughter}.`)];
    if (events.length && (selected === null || selectedAt >= 0) && !births.length) setMessage(events.join(" "));
    if (next.world.generation >= 180 || next.world.outcome === "extinct") { setPlaying(false); setScanning(false); }
  }, [frame, selected, scanning]);
  useEffect(() => () => { if (markerTimer.current !== null) window.clearTimeout(markerTimer.current); }, []);
  useEffect(() => { if (!playing || ended) return; habitatTimer.current = window.setInterval(advance, TICK_MS); return () => { if (habitatTimer.current !== null) window.clearInterval(habitatTimer.current); habitatTimer.current = null; }; }, [playing, ended, advance]);
  useEffect(() => { const canvas = canvasRef.current; if (!canvas) return; const redraw = () => paint(canvas, frame, focus, idToCell, mutationMarker); redraw(); const observer = new ResizeObserver(redraw); observer.observe(canvas); return () => observer.disconnect(); }, [frame, focus, idToCell, mutationMarker, comparing]);
  const restart = () => {
    const seed = seedText.trim() === "" ? NaN : Number(seedText); if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) { setMessage("Seed must be a non-negative whole number from 0 to 4294967295."); return; }
    setPlaying(false); setScanning(false); setMutationEvidence(null); setMutationFork(null); setMutationMarker(null); if (markerTimer.current !== null) window.clearTimeout(markerTimer.current); setSelected(null); setReleasedIds([]); setCohortInspection(null); setRunningSeed(seed); setFrame(createBondHabitat(seed, mode, food)); setMessage(`Restarted seed ${seed} · ${mode} bonds · ${food} food.`);
  };
  const selectBoardCell = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect(), pad = Math.max(10, Math.min(20, rect.width * .025));
    const x = Math.floor((event.clientX - rect.left - pad) / ((rect.width - 2 * pad) / 50)), y = Math.floor((event.clientY - rect.top - pad) / ((rect.height - 2 * pad) / 50));
    if (x < 0 || y < 0 || x >= 50 || y >= 50) return;
    const at = y * GRID_SIZE + x;
    if (!frame.world.occupied[at]) { setMessage("No organism in that cell; choose an occupied cell."); return; }
    selectOrganism(frame.world.organismId[at]);
  };
  const selectOrganism = (id: number) => {
    const at = frame.world.organismId.indexOf(id);
    if (!id || at < 0 || frame.world.occupied[at] !== 1) { setMessage(`Organism ${id} is no longer alive in this world.`); setSelected(null); return; }
    setSelected(id);
    setMessage(`Following organism ${id}${frame.bonds.some(b => b.parent === id || b.daughter === id) ? " and its connected bonded group" : " · no active bond is connected yet"}.`);
  };
  const moveBoardFocus = (event: React.KeyboardEvent<HTMLCanvasElement>) => {
    const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : event.key === "ArrowDown" ? 50 : event.key === "ArrowUp" ? -50 : 0;
    if (!delta) return; event.preventDefault();
    let current = selected === null ? frame.world.organismId.findIndex((id, at) => id !== 0 && frame.world.occupied[at] === 1) : frame.world.organismId.findIndex((id, at) => id === selected && frame.world.occupied[at] === 1);
    if (current < 0) { setSelected(null); current = frame.world.occupied.findIndex(Boolean); if (current < 0) return; }
    for (let distance = 1; distance <= 2500; distance++) {
      const x = ((current % 50 + (delta % 50) * distance) % 50 + 50) % 50;
      const y = ((Math.floor(current / 50) + (delta === 50 ? distance : delta === -50 ? -distance : 0)) % 50 + 50) % 50;
      const at = y * GRID_SIZE + x, candidate = frame.world.organismId[at];
      if (candidate && frame.world.occupied[at] === 1) { selectOrganism(candidate); return; }
    }
  };
  const adoptStudyFrame = (studyFrame: BondFrame, id: number) => {
    setPlaying(false); setScanning(false); setMutationEvidence(null); setMutationFork(null); setMutationMarker(null); setCohortInspection(null);
    setMode(studyFrame.mode); setFood(studyFrame.food);
    setSeedText(String(studyFrame.world.seed)); setRunningSeed(studyFrame.world.seed);
    setFrame(studyFrame); setReleasedIds([]);
    const at = studyFrame.world.organismId.indexOf(id);
    const isLiving = id !== 0 && at >= 0 && studyFrame.world.occupied[at] === 1;
    setSelected(isLiving ? id : null);
    setMessage(isLiving ? `Following organism ${id} from Bond Study.` : `Bond Study organism ${id} is not living in the supplied frame; follow cleared.`);
    window.requestAnimationFrame(() => canvasRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };
  const adoptCohortFrame = (cohortFrame: BondFrame, ids: number[], row: { seed: number; mode: BondMode; food: BondFood; groups: unknown[] }, group: { size: number; meanPropensity: number; viableDaughters: number; status: string } | null) => {
    setPlaying(false); setScanning(false); setMutationEvidence(null); setMutationFork(null); setMutationMarker(null); setMode(row.mode); setFood(row.food);
    setSeedText(String(row.seed)); setRunningSeed(row.seed); setFrame(cohortFrame); setReleasedIds([]);
    const member = ids[0] ?? null;
    setSelected(member);
    const noGroupLabel = row.groups.length === 0 ? "Recorded world has no enrolled groups; solitary cells are not groups" : "No group selected for display; this is not group output";
    setCohortInspection({ ids, label: group ? `Recorded group · ${group.size} members · mean propensity ${formatMeanPropensity(group.meanPropensity)} · ${group.viableDaughters} direct daughters observed by horizon · ${describeCohortStatus(group.status)}` : noGroupLabel });
    setMessage(group ? `Inspecting recorded cohort group with ${ids.length} members at generation 90; later outcome is retrospective.` : row.groups.length === 0 ? "Inspecting a recorded world with no enrolled groups at generation 90; solitary cells remain separate." : "Inspecting a recorded world without selecting a group; no group output is inferred.");
    window.requestAnimationFrame(() => canvasRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };
  const generation = frame.world.generation;
  const activeBond = selected === null ? undefined : frame.bonds.find(b => b.parent === selected || b.daughter === selected);
  const selectedRelease = selected === null ? undefined : frame.broken.find(e => e.reason === "release" && (e.bond.parent === selected || e.bond.daughter === selected))?.bond;
  const selectedBond = selectedRelease ?? activeBond;
  const changed = frame.mode !== mode || frame.food !== food || runningSeed !== (seedText.trim() === "" ? NaN : Number(seedText));
  const focusIds = [...focus].sort((a, b) => a - b);
  const focusLabel = `${focusIds.slice(0, 12).join(", ") || "none"}${focusIds.length > 12 ? ` · ${focusIds.length - 12} more` : ""}`;
  const live = (id: number) => idToCell.has(id);
  const eventLines = [
    ...(selectedRelease ? [`Bond release: ${selectedRelease.parent} → ${selectedRelease.daughter}`] : []),
    ...frame.broken.filter(e => !(selectedRelease && e.bond === selectedRelease)).slice(0, 3).map(e => `Bond ${e.reason}: ${e.bond.parent} → ${e.bond.daughter}`),
    ...frame.formed.slice(0, 4).map(b => `Bond formed: ${b.parent} → ${b.daughter}`),
  ];
  return <div onClickCapture={invalidateReplayIntent} onChangeCapture={invalidateReplayIntent} onKeyDownCapture={invalidateReplayIntent}>
    {comparing ? <BondMutationFamily key={`${mutationEvidence.birth.generation}-${mutationEvidence.birth.daughter}`} birth={mutationEvidence.birth} before={mutationEvidence.before} pausedGeneration={pausedFrame?.world.generation ?? generation} onReturn={() => { if (habitatTimer.current !== null) window.clearInterval(habitatTimer.current); setFrame(frameAtCompare.current ?? frame); frameAtCompare.current = null; setPausedFrame(null); setMutationFork(null); window.requestAnimationFrame(() => { mutationCompareRef.current?.focus(); mutationCompareRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }); }} /> : <>
    <main className={styles.page}>
    <header className={styles.header}><div><p className={styles.kicker}>LOCAL FIXED-RULE EXPERIMENT</p><h1>Bond habitat</h1><p>Follow a cell division. Can the pieces grow after a bond breaks?</p><p><Link href="/experiment/bonds/exchange">Energy exchange microscope →</Link> <span>Opt-in paired-world experiment</span></p></div><Link href="/">← LifePot home</Link></header>
    <fieldset className={styles.controls} disabled={!ready}>
    <section className={styles.layout} aria-label="Bond habitat experiment">
      <div className={styles.boardWrap}>
        <div className={styles.stage}>
          <div className={styles.boardTop}><strong>Habitat · generation {generation} / 180</strong><span>{frame.world.stats.population} alive</span></div>
          <canvas inert={!ready} ref={canvasRef} className={styles.board} role="application" tabIndex={0} aria-label="50 by 50 habitat board; click an organism to follow its bonded family, or use arrow keys to move to an occupied neighbor" data-focus-organism-ids={focusIds.join(",")} data-mutation-daughter-id={mutationMarker ?? ""} onClick={selectBoardCell} onKeyDown={moveBoardFocus} />
          {!ready && <div className={styles.preparing} role="status">
            <span>Preparing habitat…</span>
            {/* A native document request still works if the app scripts never arrive. */}
            <a href="">Reload habitat</a>
            <noscript>Enable JavaScript to play.</noscript>
          </div>}
        </div>
        <div className={styles.legend}><span><i className={styles.organismKey}/> organisms</span><span><i className={styles.bondKey}/> actual active parent–daughter bond</span></div>
        <div className={styles.playControls}><button onClick={() => { setPlaying(v => !v); setScanning(false); }} disabled={ended} aria-label={playing ? scanning ? "Stop mutation search" : "Pause habitat" : generation ? "Resume habitat" : "Start habitat"}>{playing ? scanning ? "Stop search" : "Pause" : generation ? "Resume" : "Start"}</button><button onClick={() => { setPlaying(false); setScanning(false); advance(); }} disabled={ended}>Step 1 generation</button><span>{ended ? frame.world.outcome === "extinct" ? "Ended · population extinct" : "Ended · 180-generation observation complete" : scanning ? "Searching · ordinary speed · one generation per 0.9 s" : playing ? "Running · one generation per 0.9 s" : "Paused"}</span></div>
        <section className={styles.boardReadout} aria-label="Live bond and event details">
          <strong>{selected === null ? "Follow an organism" : `Following organism ID ${selected}`}</strong>
          {cohortInspection && <p><b>Recorded cohort origin · generation 90:</b> {cohortInspection.label} · enrolled IDs: {cohortInspection.ids.length ? cohortInspection.ids.join(", ") : "none"}.</p>}
          {selected !== null ? (
            <>
              <p>{selectedBond ? `${selectedRelease ? "Released bond" : "Active bond"} ${selectedBond.parent} → ${selectedBond.daughter}` : "No active bond connected to this organism."} · live connected IDs: {focusLabel}</p>
              {selectedBond && <p>Actual propensity · parent #{selectedBond.parent}: {frame.mode === "off" ? "unavailable" : frame.propensity.get(selectedBond.parent) ?? "unavailable"}/255 · daughter #{selectedBond.daughter}: {frame.mode === "off" ? "unavailable" : frame.propensity.get(selectedBond.daughter) ?? "unavailable"}/255</p>}
            </>
          ) : cohortInspection?.ids.length ? <p><b>Live connected IDs:</b> no selected member is currently being followed.</p> : null}
          <p><b>Local events · generation {generation}:</b> {eventLines.length ? eventLines.join(" · ") : "none"}{frame.broken.length + frame.formed.length > eventLines.length ? ` · ${frame.broken.length + frame.formed.length - eventLines.length} more events` : ""}</p>
          {releasedIds.some(live) && <div className={styles.reselect}>Released living IDs: {releasedIds.filter(live).map(id => <button key={id} onClick={() => selectOrganism(id)}>Follow #{id}</button>)}</div>}
        </section>
        <div className={styles.mutationSearch}><div><strong>Notice an inherited change</strong><p>Find a real newborn whose attachment value changed, then follow that branch beside its parent-value counterpart.</p></div><button onClick={() => { if (scanning) { setScanning(false); setPlaying(false); setMessage("Mutation search cancelled; habitat paused."); } else { setScanning(true); setPlaying(true); setMessage("Finding the next actual changed-propensity birth at ordinary speed."); } }} disabled={frame.mode !== "inherited" || ended}>{scanning ? "Cancel search" : "Find next mutation"}</button>{frame.mode !== "inherited" && <p className={styles.mutationGuard}>{frame.mode === "fixed" ? "Mutations are off in fixed mode; no changed propensity is produced." : "Mutations are off in this habitat; no changed propensity is produced."}</p>}</div>
        {mutationEvidence && <section className={styles.mutationEvent} role="region" aria-label="Observed mutation"><div className={styles.eventHead}><div><span>HISTORICAL OBSERVATION · GENERATION {mutationEvidence.birth.generation}</span><h2>One daughter received a changed attachment value</h2></div><span className={styles.eventMark} aria-hidden="true">↳</span></div><p>Parent <b>#{mutationEvidence.birth.parent}</b> · before division {mutationEvidence.birth.parentValue}/255 → daughter <b>#{mutationEvidence.birth.daughter}</b> {mutationEvidence.birth.daughterValue}/255. This was the measured newborn; its board marker fades after 2.4 seconds.</p><button ref={mutationCompareRef} onClick={() => { setPlaying(false); if (habitatTimer.current !== null) window.clearInterval(habitatTimer.current); frameAtCompare.current = frame; setPausedFrame(frame); setScanning(false); setMutationFork(createMutationFork(mutationEvidence.before, mutationEvidence.birth)); }}>Compare family histories</button><button className={styles.clearMutation} onClick={() => { setMutationEvidence(null); setMutationMarker(null); if (markerTimer.current !== null) window.clearTimeout(markerTimer.current); }}>Clear historical evidence</button></section>}
      </div>
      <aside className={styles.panel}>
        <h2>Experiment rules</h2><p className={styles.note}>Attached grazers stay put, even when a neighboring cell has more food. A bond may release or disappear when an endpoint dies. This world runs locally, without Jev.</p>
        <label>Bond mode<select value={mode} onChange={e => setMode(e.target.value as BondMode)}><option value="inherited">Inherited · propensity may change</option><option value="fixed">Fixed · constant propensity</option><option value="off">Off · no bonds</option></select></label>
        <label>Food<select value={food} onChange={e => setFood(e.target.value as BondFood)}><option value="rich">Rich</option><option value="scarce">Scarce</option></select></label>
        <label>Seed<input inputMode="numeric" value={seedText} onChange={e => setSeedText(e.target.value)} aria-label="Experiment seed" /></label>
        <button className={styles.restart} onClick={restart}>Restart with these settings</button>
        <div className={styles.readout}><div><span>Running settings</span><strong>{frame.mode} · {frame.food} · seed {runningSeed}</strong></div><div><span>Pending settings</span><strong>{mode} · {food} · seed {seedText || "empty"}{changed ? " · unapplied" : " · same"}</strong></div><div><span>Active bonds</span><strong data-testid="bond-count">{frame.bonds.length}</strong></div><div><span>Formed this step</span><strong>{frame.formed.length}</strong></div><div><span>Generation</span><strong>{generation} / 180</strong></div><div><span>Population</span><strong>{frame.world.stats.population}</strong></div></div>
        <div className={styles.follow}><h3>Connected bond detail</h3><p>{selected === null ? "Select a living organism on the board. This view follows connected bond endpoints, not a reproduction outcome." : `Organism ID ${selected} · connected IDs ${focusLabel}`}</p><BondLens frame={frame} selected={selected} idToCell={idToCell}/></div>
        <p className={styles.liveMessage} role="status" aria-live="polite">{message}</p>
        <p className={styles.caveat}>Bond formation, native release, division and organism loss are separate observations. A split or release is not labeled successful reproduction.</p>
      </aside>
    </section>
    </fieldset>
    </main>
    <fieldset className={styles.controls} disabled={!ready}>
    <BondStudy currentIntent={() => habitatIntent.current} onVisit={adoptStudyFrame} />
    <BondCohort currentIntent={() => habitatIntent.current} onVisit={adoptCohortFrame} />
    </fieldset>
    </>}
  </div>;
}