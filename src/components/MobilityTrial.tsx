"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import { makeMobilityTrial, MOBILITY_TRIAL_HORIZON } from "@/game/mobility-trial";
import { GRID_SIZE, TRAIT_COUNT, stepSimulation, type SimulationState } from "@/game/world";
import { roleColor } from "@/game/world-presentation";
import { microscopicSprite, paintResourceField } from "@/game/microscopic-renderer";

const DEFAULT_SEED = 17;
const PAGE_SIZE = 10;
const HISTORY_LIMIT = 24;
type Arm = 64 | 192;
type Food = "scarce" | "rich";
type FamilyRecord = { parent: number | null; first: number; last: number; mobility: number | null };
type TrialEvent = { key: string; generation: number; kind: "birth" | "death"; organismId: number; parentId?: number };

function Board({ state, selectedId, onSelect }: { state: SimulationState; selectedId: number | null; onSelect: (id: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const paint = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      el.width = Math.round(rect.width * dpr); el.height = Math.round(rect.height * dpr);
      const ctx = el.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#9baba4"; ctx.fillRect(0, 0, rect.width, rect.height);
      const pad = 18, cw = (rect.width - 2 * pad) / GRID_SIZE, ch = (rect.height - 2 * pad) / GRID_SIZE;
      paintResourceField(ctx, pad, cw, ch, rect.width, rect.height, state.resources, state.hazards, true);
      ctx.save(); ctx.beginPath(); ctx.rect(pad, pad, rect.width - 2 * pad, rect.height - 2 * pad); ctx.clip();
      for (let i = 0; i < state.guild.length; i++) {
        if (!state.guild[i]) continue;
        const id = state.organismId[i];
        const species = state.config.rules?.species[state.ruleSpecies[i] - 1];
        const pitch = Math.min(cw, ch), color = roleColor(species?.role, species?.id ?? "");
        const sprite = microscopicSprite(species?.role, color, id % 12, pitch, 1);
        const cx = pad + (i % GRID_SIZE + .5) * cw, cy = pad + (Math.floor(i / GRID_SIZE) + .5) * ch;
        if (sprite) ctx.drawImage(sprite, cx - pitch * .59, cy - pitch * .59, pitch * 1.18, pitch * 1.18);
        if (id === selectedId) {
          ctx.beginPath(); ctx.arc(cx, cy, pitch * .43, 0, Math.PI * 2);
          ctx.strokeStyle = "#07100f"; ctx.lineWidth = Math.max(2, pitch * .28); ctx.stroke();
          ctx.beginPath(); ctx.arc(cx, cy, pitch * .43, 0, Math.PI * 2);
          ctx.strokeStyle = "#ffffff"; ctx.lineWidth = Math.max(1.5, pitch * .13); ctx.stroke();
        }
      }
      ctx.restore();
    };
    paint();
    const observer = new ResizeObserver(paint); observer.observe(el);
    return () => observer.disconnect();
  }, [state, selectedId]);
  const selectAt = (event: MouseEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect(), pad = 18;
    const x = Math.floor((event.clientX - rect.left - pad) / ((rect.width - 2 * pad) / GRID_SIZE));
    const y = Math.floor((event.clientY - rect.top - pad) / ((rect.height - 2 * pad) / GRID_SIZE));
    if (x < 0 || x >= GRID_SIZE || y < 0 || y >= GRID_SIZE) return;
    const index = y * GRID_SIZE + x;
    if (state.guild[index]) onSelect(state.organismId[index]);
  };
  return <canvas ref={canvas} role="img" aria-label={`Microscopic grazer habitat at generation ${state.generation}`} onClick={selectAt} className="mobility-board" />;
}

function founderRecord(initial: SimulationState): Map<number, FamilyRecord> {
  const cell = initial.occupied.findIndex(Boolean);
  return new Map([[initial.organismId[cell], {parent: null, first: 0, last: 0, mobility: initial.traits[cell * TRAIT_COUNT + 2]}]]);
}

export function MobilityTrial() {
  const [seedInput, setSeedInput] = useState(String(DEFAULT_SEED));
  const [arm, setArm] = useState<Arm>(64);
  const [food, setFood] = useState<Food>("rich");
  const [state, setState] = useState<SimulationState>(() => makeMobilityTrial(DEFAULT_SEED, 64, "rich"));
  const stateRef = useRef(state);
  const [playing, setPlaying] = useState(false);
  const playingRef = useRef(false);
  const [seedError, setSeedError] = useState("");
  const [records, setRecords] = useState<Map<number, FamilyRecord>>(() => founderRecord(state));
  const [events, setEvents] = useState<TrialEvent[]>([]);
  const [eventCounts, setEventCounts] = useState({ births: 0, deaths: 0 });
  const eventSerial = useRef(0);
  const [selectedId, setSelectedId] = useState<number | null>(1);
  const [page, setPage] = useState(0);

  const reset = useCallback((requestedSeed = seedInput, nextArm = arm, nextFood = food) => {
    const parsed = Number(requestedSeed);
    if (!requestedSeed.trim() || !Number.isInteger(parsed) || parsed < 0 || parsed > 0xffff_ffff) {
      setSeedError("Enter a whole-number seed from 0 to 4294967295. The current run is unchanged.");
      return false;
    }
    const initial = makeMobilityTrial(parsed, nextArm, nextFood);
    stateRef.current = initial; playingRef.current = false;
    setSeedInput(String(parsed)); setSeedError(""); setArm(nextArm); setFood(nextFood); setState(initial); setPlaying(false);
    setRecords(founderRecord(initial));
    setEvents([]); setEventCounts({ births: 0, deaths: 0 }); eventSerial.current = 0; setSelectedId(1); setPage(0);
    return true;
  }, [seedInput, arm, food]);

  const step = useCallback(() => {
    const current = stateRef.current;
    if (current.outcome !== "running") { playingRef.current = false; setPlaying(false); return; }
    const next = stepSimulation(current);
    stateRef.current = next; setState(next);
    const additions: TrialEvent[] = [];
    for (const event of next.events) {
      if (event.kind === "birth" || event.kind === "death") {
        additions.push({ key: `${++eventSerial.current}`, generation: event.generation, kind: event.kind, organismId: event.organismId, ...(event.kind === "birth" ? { parentId: event.parentId } : {}) });
      }
    }
    setRecords(old => {
      const nextRecords = new Map(old);
      for (let i = 0; i < next.guild.length; i++) {
        if (!next.guild[i]) continue;
        const id = next.organismId[i], existing = nextRecords.get(id);
        nextRecords.set(id, { parent: existing?.parent ?? (next.parentId[i] || null), first: existing?.first ?? next.generation, last: next.generation, mobility: next.traits[i * TRAIT_COUNT + 2] });
      }
      for (const event of next.events) {
        if (event.kind === "birth" && !nextRecords.has(event.organismId)) nextRecords.set(event.organismId, { parent: event.parentId ?? null, first: event.generation, last: event.generation, mobility: null });
      }
      return nextRecords;
    });
    if (additions.length) {
      setEvents(old => [...old, ...additions].slice(-HISTORY_LIMIT));
      setEventCounts(old => ({ births: old.births + additions.filter(event => event.kind === "birth").length, deaths: old.deaths + additions.filter(event => event.kind === "death").length }));
    }
    if (next.outcome !== "running" || next.generation >= MOBILITY_TRIAL_HORIZON) { playingRef.current = false; setPlaying(false); }
  }, []);
  const togglePlaying = () => {
    const next = !playingRef.current;
    if (next && (stateRef.current.outcome !== "running" || stateRef.current.generation >= MOBILITY_TRIAL_HORIZON)) return;
    playingRef.current = next; setPlaying(next);
  };
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(step, 450);
    return () => window.clearInterval(timer);
  }, [playing, step]);

  const founders = useMemo(() => new Set([1]), []);
  const living = useMemo(() => {
    const result = new Map<number, number>();
    for (let i = 0; i < state.guild.length; i++) if (state.guild[i]) result.set(state.organismId[i], i);
    return result;
  }, [state]);
  const familyRows = useMemo(() => [...records.entries()], [records]);
  const pages = Math.max(1, Math.ceil(familyRows.length / PAGE_SIZE));
  const shownRows = familyRows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const livingDescendants = [...living.keys()].filter(id => !founders.has(id)).length;
  const selectedIndex = selectedId === null ? -1 : living.get(selectedId) ?? -1;
  const selectedRecord = selectedId === null ? undefined : records.get(selectedId);
  const selectedCue = selectedId === null ? "Select an organism to inspect its family cue." : selectedIndex >= 0
    ? `Selected #${selectedId}: ${selectedRecord?.parent ? `living child of #${selectedRecord.parent}` : "living founder"} · mobility ${state.traits[selectedIndex * TRAIT_COUNT + 2]}.`
    : `Selected #${selectedId}: not living${selectedRecord?.parent ? ` · child of #${selectedRecord.parent}` : ""}.`;
  const currentStory = events.at(-1);
  const terminal = state.outcome !== "running" || state.generation >= MOBILITY_TRIAL_HORIZON;

  return <section className="mobility-trial-shell">
    <header className="mobility-trial-header"><Link href="/learn">← Learn</Link><span>FIXED-RULE EXPERIMENT</span><Link href="/play">Main game ↗</Link></header>
    <section className="mobility-trial-intro"><p className="mobility-eyebrow">OPTIONAL PLAYABLE EXPERIMENT</p><h1>Mobility in a grazer family</h1><p>A grazer can save energy on each move but pay more to stay alive. Follow its family, then try the same world with a different starting mobility. The board shows one run; the comparison below covers ten seeds.</p></section>
    <section className="mobility-controls" aria-label="Experiment controls">
      <label>Seed (next reset) <input aria-label="Seed (next reset)" type="number" min={0} max={4294967295} step={1} value={seedInput} onChange={e => { setSeedInput(e.target.value); setSeedError(""); }} /></label>
      <label>Food <select aria-label="Food abundance" value={food} onChange={e => reset(String(state.seed), arm, e.target.value as Food)}><option value="scarce">Scarce</option><option value="rich">Rich</option></select></label>
      <label>Mobility arm <select aria-label="Mobility arm" value={arm} onChange={e => reset(String(state.seed), Number(e.target.value) as Arm, food)}><option value={64}>Lower mobility (64)</option><option value={192}>Higher mobility (192)</option></select></label>
      <button type="button" onClick={() => reset()}>Reset this arm</button>
      <button type="button" onClick={togglePlaying} disabled={terminal} aria-label={playing ? "Pause" : "Play"}>{playing ? "Pause" : "Play"}</button>
      <button type="button" onClick={step} disabled={terminal}>Step one generation</button>
    </section>
    {seedError && <p role="alert" className="mobility-seed-error">{seedError}</p>}
    <p className="mobility-reset-note">Use Reset to apply a new seed. Changing mobility keeps the current seed and food and starts again at generation 0.</p>
    <div className="mobility-trial-grid">
      <section className="mobility-board-panel" aria-label="Observed world"><h2>Observed world</h2><p className="mobility-current-story" role="status">{selectedCue}</p><Board state={state} selectedId={selectedId} onSelect={setSelectedId}/><p>Generation {state.generation} · {state.stats.population} living · {livingDescendants} living descendants · {state.stats.births} births · {state.stats.deaths} deaths</p></section>
      <section className="mobility-family-panel"><p className="mobility-eyebrow">CURRENT RUN · SEED {state.seed} · {arm} MOBILITY</p><h2>Family history</h2><p>{eventCounts.births} observed births · {eventCounts.deaths} observed deaths · {records.size} IDs recorded. </p>
        <p className="mobility-story">{currentStory ? currentStory.kind === "birth" ? `Gen ${currentStory.generation}: #${currentStory.organismId} was born to #${currentStory.parentId ?? "an unrecorded parent"}.` : `Gen ${currentStory.generation}: #${currentStory.organismId} died.` : "No birth or death observed yet; descendants appear only if the simulation produces them."}</p>
        <div className="mobility-family-nav"><button type="button" disabled={page === 0} onClick={() => setPage(p => Math.max(0, p - 1))}>Previous IDs</button><span>Page {page + 1} of {pages}</span><button type="button" disabled={page + 1 >= pages} onClick={() => setPage(p => Math.min(pages - 1, p + 1))}>Next IDs</button></div>
        <div className="mobility-family-list">{shownRows.map(([id, row]) => <article key={id}><button type="button" aria-pressed={selectedId === id} onClick={() => setSelectedId(id)}><strong>Organism #{id}{founders.has(id) ? " · founder" : " · descendant"}</strong></button><span>Mobility trait: {row.mobility === null ? "not observed in a living snapshot" : row.mobility}</span><span>Parent ID: {row.parent ? `#${row.parent}${records.has(row.parent) ? " (observed)" : " (missing)"}` : "none recorded · founder"}</span><span>{living.has(id) ? `Living at generation ${state.generation}` : "Not currently living"}</span></article>)}</div>
        <details><summary>Recent family events ({events.length} retained)</summary><ol>{events.slice().reverse().map(event => <li key={event.key}>Gen {event.generation}: {event.kind === "birth" ? `#${event.organismId} born to #${event.parentId ?? "unknown"}` : `#${event.organismId} died`}</li>)}</ol><p>At most {HISTORY_LIMIT} recent events are retained; simulation frames are not stored.</p></details>
      </section>
    </div>
  </section>;
}
