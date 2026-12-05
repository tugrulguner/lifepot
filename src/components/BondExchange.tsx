"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { BondFood, BondFrame } from "@/game/bond-contract";
import { createBondHabitat, stepBondHabitat } from "@/game/bond-habitat";
import { bondSegment, familyIds, indexOrganisms } from "@/game/bond-geometry";
import { largestStructure } from "@/game/exchange-component";
import { createExchange, stepExchange, type ExchangeFrame, type ExchangeTransfer } from "@/game/bond-exchange";
import { GRID_SIZE } from "@/game/world";
import { roleColor } from "@/game/world-presentation";
import { microscopicSprite, paintResourceField } from "@/game/microscopic-renderer";
import styles from "./BondExchange.module.css";

const SEED = 11;
const TICK_MS = 950;

function drawWorld(canvas: HTMLCanvasElement, frame: BondFrame, selected: number | null) {
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 20 || rect.height < 20) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pad = 12;
  const cw = (rect.width - pad * 2) / GRID_SIZE;
  const ch = (rect.height - pad * 2) / GRID_SIZE;
  ctx.fillStyle = "#d5dfd9";
  ctx.fillRect(0, 0, rect.width, rect.height);
  paintResourceField(ctx, pad, cw, ch, rect.width, rect.height, frame.world.resources, frame.world.hazards, false);
  const ids = indexOrganisms(frame.world);
  const focus = selected === null ? new Set<number>() : familyIds(selected, frame.bonds);
  // Only native active edges are drawn here. Transfer history lives in its own ledger.
  ctx.save();
  ctx.beginPath(); ctx.rect(pad, pad, cw * GRID_SIZE, ch * GRID_SIZE); ctx.clip();
  for (const edge of frame.bonds) {
    const segment = bondSegment(frame.world, edge, GRID_SIZE, ids);
    if (!segment) continue;
    ctx.strokeStyle = focus.has(edge.parent) || focus.has(edge.daughter) ? "#c21d62" : "#f1a52b";
    ctx.lineWidth = Math.max(2.3, Math.min(cw, ch) * 0.42);
    ctx.lineCap = "round";
    for (const ox of segment.wrapsX ? [-GRID_SIZE, 0, GRID_SIZE] : [0]) {
      for (const oy of segment.wrapsY ? [-GRID_SIZE, 0, GRID_SIZE] : [0]) {
        ctx.beginPath();
        ctx.moveTo(pad + segment.from[0] * cw + ox * cw, pad + segment.from[1] * ch + oy * ch);
        ctx.lineTo(pad + segment.to[0] * cw + ox * cw, pad + segment.to[1] * ch + oy * ch);
        ctx.stroke();
      }
    }
  }
  for (let at = 0; at < frame.world.guild.length; at++) {
    if (!frame.world.occupied[at]) continue;
    const id = frame.world.organismId[at];
    const role = frame.world.config.rules?.species[frame.world.ruleSpecies[at] - 1]?.role;
    const color = roleColor(role, "bond");
    const pitch = Math.min(cw, ch);
    const sprite = microscopicSprite(role, color, id % 12, pitch, 1);
    const x = pad + (at % GRID_SIZE + 0.5) * cw;
    const y = pad + (Math.floor(at / GRID_SIZE) + 0.5) * ch;
    ctx.globalAlpha = focus.size && !focus.has(id) ? 0.2 : selected === id ? 1 : 0.92;
    if (sprite) ctx.drawImage(sprite, x - pitch * 0.63, y - pitch * 0.63, pitch * 1.26, pitch * 1.26);
    else { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, Math.max(2, pitch * 0.42), 0, Math.PI * 2); ctx.fill(); }
    if (selected === id) {
      ctx.globalAlpha = 1; ctx.strokeStyle = "#173d34"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, y, Math.max(4, pitch * 0.72), 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.restore();
}

/** A detail of the previous pass, not an animation of cells moving now. */
function TransferLens({event}: {event:ExchangeTransfer}) {
  const delta = (a:number,b:number) => (b-a+GRID_SIZE+GRID_SIZE/2)%GRID_SIZE-GRID_SIZE/2;
  const dx=delta(event.donorAt%GRID_SIZE,event.recipientAt%GRID_SIZE);
  const dy=delta(Math.floor(event.donorAt/GRID_SIZE),Math.floor(event.recipientAt/GRID_SIZE));
  const x1=100-dx*30,y1=47-dy*26,x2=100+dx*30,y2=47+dy*26;
  const angle=Math.atan2(y2-y1,x2-x1)*180/Math.PI;
  return <figure style={{margin:'8px 0',background:'#18332e',color:'#e8f3eb',borderRadius:10,padding:'8px 14px'}}>
    <figcaption>One unit passed · generation {event.fromGeneration}</figcaption>
    <svg width="100%" height="103" viewBox="0 0 200 94" role="img" aria-label={`Transfer from #${event.donor} to #${event.recipient} at generation ${event.fromGeneration}`}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#eeb966" strokeWidth="3"/>
      <path d="M-5 -5 L3 0 L-5 5" fill="none" stroke="#ffe8a5" strokeWidth="3" transform={`translate(100 47) rotate(${angle})`}/>
      {[[x1,y1,'#f6bf6a'],[x2,y2,'#93dac3']].map(([x,y,color],i)=><g key={i} transform={`translate(${x} ${y})`}><ellipse rx="13" ry="11" fill="#304c44" stroke={String(color)} strokeWidth="2.5"/><ellipse cx="-3" cy="-1" rx="5" ry="3.5" fill={String(color)}/><circle cx="6" cy="3" r="2" fill={String(color)}/></g>)}
    </svg><small>Donor #{event.donor} (−1) → recipient #{event.recipient} (+1) · positions before the step</small>
  </figure>;
}
function StructureLens({frame,selected,ids}: {frame:BondFrame;selected:number;ids:ReadonlyMap<number,number>}) {
  const ref=useRef<HTMLCanvasElement>(null);
  const members=useMemo(()=>familyIds(selected,frame.bonds),[selected,frame.bonds]);
  const edges=useMemo(()=>frame.bonds.filter(e=>members.has(e.parent)),[frame.bonds,members]);
  useEffect(()=>{
    const c=ref.current?.getContext('2d'); if(!c || !edges.length)return;
    // Unfold along actual bonds so even a structure crossing the world seam stays local.
    const neighbors=new Map<number,number[]>();
    for(const {parent,daughter} of edges)for(const [a,b] of [[parent,daughter],[daughter,parent]]){
      if(!neighbors.has(a))neighbors.set(a,[]); neighbors.get(a)!.push(b);
    }
    const relative=new Map<number,[number,number]>([[selected,[0,0]]]), queue=[selected];
    const d=(a:number,b:number)=>(b-a+GRID_SIZE+GRID_SIZE/2)%GRID_SIZE-GRID_SIZE/2;
    for(let i=0;i<queue.length;i++){
      const id=queue[i], at=ids.get(id)!, [x,y]=relative.get(id)!;
      for(const other of neighbors.get(id)??[])if(!relative.has(other)){
        const to=ids.get(other)!; relative.set(other,[x+d(at%GRID_SIZE,to%GRID_SIZE),y+d(Math.floor(at/GRID_SIZE),Math.floor(to/GRID_SIZE))]);queue.push(other);
      }
    }
    const extent=[...relative.values()].reduce((n,[x,y])=>Math.max(n,Math.abs(x),Math.abs(y)),0);
    const pitch=Math.min(58,166/(2*extent+1));
    const pos=(id:number)=>{const [x,y]=relative.get(id)!;return [180+x*pitch,90+y*pitch]};
    c.setTransform(2,0,0,2,0,0);c.fillStyle='#19332f';c.fillRect(0,0,360,180);
    c.strokeStyle='#a8c8b61c';c.lineWidth=.8;
    for(let i=-Math.ceil(185/pitch);i<=Math.ceil(185/pitch);i++){
      c.beginPath();c.moveTo(180+(i+.5)*pitch,0);c.lineTo(180+(i+.5)*pitch,180);
      c.moveTo(0,90+(i+.5)*pitch);c.lineTo(360,90+(i+.5)*pitch);c.stroke();
    }
    for(const edge of edges){const [x,y]=pos(edge.parent),[a,b]=pos(edge.daughter);c.strokeStyle='#f4bb72';c.lineWidth=Math.max(2,pitch*.13);c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke()}
    for(const id of queue){const [x,y]=pos(id),at=ids.get(id)!;
      const role=frame.world.config.rules?.species[frame.world.ruleSpecies[at]-1]?.role;
      const color=roleColor(role,'bond'),sprite=microscopicSprite(role,color,id%12,pitch,1);
      if(sprite)c.drawImage(sprite,x-pitch*.46,y-pitch*.46,pitch*.92,pitch*.92);
      else{c.fillStyle=color;c.beginPath();c.arc(x,y,pitch*.35,0,2*Math.PI);c.fill()}
      if(id===selected){c.strokeStyle='#e8fbdf';c.lineWidth=1.5;c.beginPath();c.arc(x,y,pitch*.45,0,2*Math.PI);c.stroke()}
    }
  },[frame,selected,ids,edges]);
  if(!edges.length)return null;
  return <figure style={{margin:'8px 0'}}><figcaption>Living structure · generation {frame.world.generation}</figcaption><canvas ref={ref} width={720} height={360} style={{width:'100%',display:'block',borderRadius:8}} role="img" aria-label={`Current bonded structure: ${members.size} cells, ${edges.length} ${edges.length===1?'bond':'bonds'}, centered on #${selected}`}/></figure>;
}
function WorldBoard({ label, frame, selected, onSelect, accent, transfers }: {
  transfers?: readonly ExchangeTransfer[]; label: string; frame: BondFrame; selected: number | null; onSelect: (id: number) => void; accent: "amber" | "teal";
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const paint = () => drawWorld(canvas, frame, selected);
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [frame, selected]);
  const choose = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const pad = 12;
    const x = Math.floor((event.clientX - rect.left - pad) / ((rect.width - 2 * pad) / GRID_SIZE));
    const y = Math.floor((event.clientY - rect.top - pad) / ((rect.height - 2 * pad) / GRID_SIZE));
    if (x < 0 || y < 0 || x >= GRID_SIZE || y >= GRID_SIZE) return;
    const at = y * GRID_SIZE + x;
    if (frame.world.occupied[at]) onSelect(frame.world.organismId[at]);
  };
  const idMap = useMemo(() => indexOrganisms(frame.world), [frame.world]);
  const connected = selected === null ? [] : [...familyIds(selected, frame.bonds)].filter(id => idMap.has(id)).sort((a, b) => a - b);
  const bondMembers = [...new Set(frame.bonds.flatMap(edge => [edge.parent, edge.daughter]))].filter(id => idMap.has(id)).sort((a, b) => a - b);
  const coords = selected === null ? null : idMap.get(selected);
  const largest = useMemo(()=>largestStructure(frame.bonds),[frame.bonds]);
  const transfer = transfers?.find(e => e.donor === selected || e.recipient === selected) ?? transfers?.[0];
  return <section className={`${styles.arm} ${styles[accent]}`} aria-label={label}>
    <div className={styles.armHeading}><div><span className={styles.armEyebrow}>{accent === "amber" ? "EXCHANGE ARM" : "NATIVE MATCH"}</span><h2>{label}</h2></div><span className={styles.generation}>GEN {frame.world.generation}</span></div>
    <canvas ref={ref} className={styles.board} role="img" aria-label={`${label} 50 by 50 toroidal board, generation ${frame.world.generation}. Click an organism to follow its actual bonded component.`} onClick={choose} />
    <div id={accent === 'amber' ? 'exchange-pass-detail' : undefined} tabIndex={-1} aria-label={`${label} microscope detail`} style={{scrollMarginTop:16}}>
      {transfer && <TransferLens event={transfer} />}
      {selected !== null && coords !== undefined && coords !== null && <StructureLens frame={frame} selected={selected} ids={idMap}/>}
    </div>
    <div className={styles.boardLegend}><span><i className={styles.cellKey} /> living cells</span><span><i className={styles.edgeKey} /> current active bonds</span><span><i className={styles.focusKey} /> followed component</span></div>
    <div className={styles.boardStats}><span><small>ALIVE</small><b>{frame.world.stats.population}</b></span><span><small>ACTIVE BONDS NOW</small><b data-testid={accent === "amber" ? "exchange-active-bonds" : "control-active-bonds"}>{frame.bonds.length}</b></span><span><small>FOLLOWED CELLS</small><b data-testid={accent === "amber" ? "exchange-connected-cells" : "control-connected-cells"}>{connected.length}</b></span><span><small>LARGEST GROUP NOW</small><b data-testid="largest-group">{largest.size}</b></span></div>
    {bondMembers.length > 0 && <div className={styles.followRow} aria-label={`${label} actual active-bond endpoints`}><button onClick={() => {if(largest.focus !== null) onSelect(largest.focus);}}>Inspect largest structure</button><span>Follow an endpoint</span>{bondMembers.slice(0, 8).map(id => <button key={id} onClick={() => onSelect(id)} aria-pressed={selected === id}>#{id}</button>)}{bondMembers.length > 8 && <small>+{bondMembers.length - 8} endpoints</small>}</div>}
    <p className={styles.coordinates}>{selected === null ? "Select a cell to follow its real bond-connected component." : coords === null || coords === undefined ? `Following #${selected} · not present in this arm` : `Following #${selected} · board cell ${coords % GRID_SIZE}, ${Math.floor(coords / GRID_SIZE)} · ${connected.length > 1 ? `connected IDs ${connected.join(", ")}` : "no active bonded neighbor"}`}</p>
  </section>;
}

function PassLedger({ transfers }: { transfers: readonly ExchangeTransfer[] }) {
  const [expanded, setExpanded] = useState(false);
  return <>
    <p>{transfers.length} {transfers.length === 1 ? 'transfer' : 'transfers'} in the last pass</p>
    {transfers.length > 12 && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? 'Show first 12' : `Show all ${transfers.length} transfers`}</button>}
    {transfers.length > 0 && <ul>{(expanded ? transfers : transfers.slice(0, 12)).map(transfer => <li key={`${transfer.donor}:${transfer.recipient}`}><b>+1</b><span>#{transfer.donor} → #{transfer.recipient}</span><small>source gen {transfer.fromGeneration} · donor {cellCoords(transfer.donorAt)} → recipient {cellCoords(transfer.recipientAt)}</small></li>)}</ul>}
  </>;
}
const cellCoords = (at: number) => `${at % GRID_SIZE}, ${Math.floor(at / GRID_SIZE)}`;

export default function BondExchange() {
  const [seedText, setSeedText] = useState(String(SEED));
  const [food, setFood] = useState<BondFood>("rich");
  const [enabled, setEnabled] = useState(true);
  const [exchange, setExchange] = useState<ExchangeFrame>(() => createExchange(SEED, "rich", true));
  const [control, setControl] = useState<BondFrame>(() => createBondHabitat(SEED, "inherited", "rich"));
  const [playing, setPlaying] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const revealTransfer = useRef(false);
  useLayoutEffect(() => {
    if (!revealTransfer.current) return;
    revealTransfer.current = false;
    const detail = document.getElementById('exchange-pass-detail');
    if (detail && window.matchMedia('(max-width: 760px)').matches) {
      detail.focus({preventScroll:true});
      detail.scrollIntoView({block:'start', behavior:'instant'});
    }
  }, [exchange]);
  const [controlSelected, setControlSelected] = useState<number | null>(null);
  const [notice, setNotice] = useState("Two identical native worlds. The amber arm adds one optional transfer pass before each bond step.");
  const [searching, setSearching] = useState(false);
  const generation = exchange.frame.world.generation;
  const ended = generation >= 180 || exchange.frame.world.outcome === "extinct" || control.world.outcome === "extinct";
  const advance = useCallback(() => {
    if (ended) { setPlaying(false); return; }
    const nextExchange = stepExchange(exchange);
    const nextControl = stepBondHabitat(control);
    setExchange(nextExchange); setControl(nextControl);
    if (nextExchange.transfers.length) setNotice(`Actual transfer pass at source generation ${nextExchange.transfers[0].fromGeneration}. The ledger records energy movement before this step; bonds shown above are current.`);
    if (nextExchange.frame.world.generation >= 180 || nextExchange.frame.world.outcome !== "running" || nextControl.world.outcome !== "running") setPlaying(false);
  }, [exchange, control, ended]);
  useEffect(() => {
    if (!playing || ended) return;
    const timer = window.setInterval(advance, TICK_MS);
    return () => window.clearInterval(timer);
  }, [playing, ended, advance]);
  const restart = (nextSeed = Number(seedText.trim() || NaN), nextFood = food, nextEnabled = enabled) => {
    if (!Number.isSafeInteger(nextSeed) || nextSeed < 0 || nextSeed > 0xffffffff) { setNotice('Enter a whole seed from 0 to 4294967295. Your current worlds have not changed.'); return; }
    setPlaying(false); setSelected(null); setControlSelected(null);
    setExchange(createExchange(nextSeed, nextFood, nextEnabled));
    setControl(createBondHabitat(nextSeed, "inherited", nextFood));
    setNotice(`Paired restart · seed ${nextSeed} · ${nextFood} food · transfer ${nextEnabled ? "enabled" : "disabled"}.`);
  };
  const seek = (stopAtTransfer: boolean) => {
    setPlaying(false); setSearching(true);
    let paired = exchange;
    let matched = control;
    let found = false;
    for (let i = 0; i < 180 && paired.frame.world.outcome === "running" && matched.world.outcome === "running" && paired.frame.world.generation < 180; i++) {
      paired = stepExchange(paired);
      matched = stepBondHabitat(matched);
      if (stopAtTransfer && paired.transfers.length > 0) { found = true; break; }
    }
    setExchange(paired); setControl(matched); setSearching(false);
    if (found) { revealTransfer.current = true; setSelected(paired.transfers[0].donor); }
    setNotice(!stopAtTransfer ? `Both worlds compared at generation ${paired.frame.world.generation}. Read the largest current bonded group in each world.` : found
      ? `Fast-forwarded both native worlds to the next real transfer at source generation ${paired.transfers[0].fromGeneration}. This is an individual example, not a panel result.`
      : `No further transfer occurred after generation ${generation} before the pair stopped. ${paired.totalTransfers} total in this run.`);
  };
  const transfers = exchange.transfers;
  return <main className={styles.page}>
    <header className={styles.header}><Link href="/experiment/bonds">← Bond habitat</Link><span>OPT-IN EXPERIMENT · VERSION 1</span></header>
    <section className={styles.intro}><p className={styles.kicker}>A PAIRED-WORLD MICROSCOPE</p><h1>Energy exchange</h1><p>Watch the same native bond world twice. One arm optionally shares energy across real, active bonds; the other remains the matched control.</p><div className={styles.claim}><b>One individual example—not evidence that group-level evolution occurred.</b><span>Energy moves; it is not created, awarded to a group, or used to change reproduction rules.</span></div></section>
    <section className={styles.toolbar} aria-label="Experiment controls">
      <label>Food<select value={food} onChange={event => { const value = event.target.value as BondFood; setFood(value); restart(exchange.frame.world.seed, value, enabled); }}><option value="rich">Rich</option><option value="scarce">Scarce</option></select></label>
      <label>Shared seed<input inputMode="numeric" value={seedText} onChange={event => setSeedText(event.target.value)} /></label>
      <label className={styles.switchLabel}><input type="checkbox" checked={enabled} onChange={event => { setEnabled(event.target.checked); restart(exchange.frame.world.seed, food, event.target.checked); }} /> Exchange rule enabled</label>
      <div className={styles.actions}><button onClick={() => { setPlaying(false); advance(); }} disabled={ended || searching}>Step both</button><button className={styles.secondary} onClick={() => { setPlaying(value => !value); }} disabled={ended || searching} aria-label={playing ? "Pause both worlds" : "Play both worlds"}>{playing ? "Pause both" : "Play both"}</button><button className={styles.search} onClick={() => seek(true)} disabled={!enabled || ended || searching}>{searching ? "Finding…" : "Find next actual transfer"}</button><button className={styles.secondary} onClick={() => seek(false)} disabled={ended || searching}>Compare final groups</button><button className={styles.reset} onClick={() => restart()} disabled={searching}>Restart pair</button></div>
    </section>
    <div className={styles.status} aria-live="polite" role="status"><span className={styles.liveDot} />{notice}<span className={styles.generationPill}>Seed <b data-testid="active-seed">{exchange.frame.world.seed}</b> · Generation <b data-testid="exchange-generation">{generation}</b> / 180</span></div>
    <section className={styles.pair} aria-label="Paired native worlds">
      <WorldBoard label="Exchange world" frame={exchange.frame} transfers={exchange.transfers} selected={selected} onSelect={setSelected} accent="amber" />
      <WorldBoard label="Control world" frame={control} selected={controlSelected} onSelect={setControlSelected} accent="teal" />
    </section>
    <section className={styles.ledger} aria-label="Transfer ledger">
      <div className={styles.ledgerHead}><div><p className={styles.kicker}>PASS COMPLETE · BEFORE NATIVE BOND STEP</p><h2>Last pass transfers</h2></div><span data-testid="exchange-transfer-count">{exchange.totalTransfers} total</span></div>
      <PassLedger key={`${exchange.frame.world.seed}:${food}:${enabled}:${generation}`} transfers={transfers} />
      <p className={styles.distinction}><strong>Read these as separate moments:</strong> “Last pass transfers” is the previous pass only. “Active bonds now” and the orange board lines show bonds currently connected after the native step. A transfer does not imply a persistent bond or group advantage.</p>
    </section>
    <footer className={styles.footer}><p>Rule: at the start of a generation, inspect active local bonds only. If endpoint energy differs by at least 16, one unit moves from higher to lower. Decisions use pre-pass energy; signed changes are applied together, before the native step.</p><p>One illustrative run is not the fixed 40-arm study. No claim about cooperation, selection, roles, or evolutionary benefit is made.</p></footer>
  </main>;
}
