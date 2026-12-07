"use client";

import { useEffect, useRef, useState } from "react";
import type { BondFrame } from "@/game/bond-contract";
import { GRID_SIZE } from "@/game/world";
import { roleColor } from "@/game/world-presentation";
import { microscopicSprite, paintResourceField } from "@/game/microscopic-renderer";
import { createMutationFork, stepMutationFork } from "@/game/bond-mutation";
import type { MutationBirth, MutationFork } from "@/game/bond-mutation";
import styles from "./BondMutationFamily.module.css";

const TICK_MS = 900;
type Props = {
  birth: MutationBirth;
  before: BondFrame;
  pausedGeneration: number;
  onReturn: () => void;
};

function aliveAt(frame: BondFrame, id: number): number {
  for (let at = 0; at < frame.world.organismId.length; at++) {
    if (frame.world.occupied[at] && frame.world.organismId[at] === id) return at;
  }
  return -1;
}
function armOutcome(fork: MutationFork, observed: boolean) {
  const arm = observed ? fork.observed : fork.unchanged;
  const daughterAlive = aliveAt(arm.frame, fork.birth.daughter) >= 0;
  return { arm, daughterAlive };
}
function FamilyMacro({ fork, observed }: { fork: MutationFork; observed: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { arm, daughterAlive } = armOutcome(fork, observed);
  const frame = arm.frame;
  const focusId = daughterAlive ? fork.birth.daughter : arm.livingDescendants[0];
  const centerAt = focusId === undefined ? fork.birth.daughterAt : aliveAt(frame, focusId);
  const caption = daughterAlive ? `Centered on daughter #${focusId}` : focusId === undefined ? 'No living family · showing birth site' : `Centered on surviving descendant #${focusId}`;
  const daughterValue = frame.propensity.get(fork.birth.daughter);
  const bondActive = frame.bonds.some(edge => edge.daughter === fork.birth.daughter);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const draw = () => {
      const center = [centerAt % GRID_SIZE, Math.floor(centerAt / GRID_SIZE)] as const;
      const family = new Set([fork.birth.daughter, ...arm.livingDescendants]);
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 20 || rect.height < 20) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr); canvas.height = Math.round(rect.height * dpr);
      const context = canvas.getContext("2d"); if (!context) return;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.fillStyle = "#dce8e1"; context.fillRect(0, 0, rect.width, rect.height);
      const span = 5, half = (span - 1) / 2, cell = Math.min(rect.width, rect.height) / span, left = (rect.width - cell * span) / 2, top = (rect.height - cell * span) / 2;
      const ids = new Map<number, number>();
      for (let at = 0; at < frame.world.organismId.length; at++) if (frame.world.occupied[at]) ids.set(frame.world.organismId[at], at);
      paintResourceField(context, 0, rect.width/GRID_SIZE, rect.height/GRID_SIZE, rect.width, rect.height,
        frame.world.resources, frame.world.hazards, false, {x:center[0]+.5,y:center[1]+.5,span});
      for (let y = 0; y < span; y++) for (let x = 0; x < span; x++) {
        const wx = (center[0] + x - half + GRID_SIZE) % GRID_SIZE, wy = (center[1] + y - half + GRID_SIZE) % GRID_SIZE, at = wy * GRID_SIZE + wx;
        context.strokeStyle = '#1a48451c'; context.lineWidth = .55; context.strokeRect(left + x * cell, top + y * cell, cell, cell);
        const id = frame.world.occupied[at] ? frame.world.organismId[at] : 0;
        if (!id) continue;
        const role = frame.world.config.rules?.species[frame.world.ruleSpecies[at] - 1]?.role;
        const color = roleColor(role, "bond"), size = cell * 0.9, sprite = microscopicSprite(role, color, id % 12, size, dpr);
        if (sprite) context.drawImage(sprite, left + x * cell + (cell - size) / 2, top + y * cell + (cell - size) / 2, size, size);
        else { context.fillStyle = color; context.beginPath(); context.arc(left + (x + 0.5) * cell, top + (y + 0.5) * cell, size * .35, 0, Math.PI * 2); context.fill(); }
        if (family.has(id)) {
          context.strokeStyle = id === fork.birth.daughter ? "#b04c29" : "#276e5a";
          context.lineWidth = Math.max(1.5, cell * .07); context.beginPath(); context.arc(left + (x + .5) * cell, top + (y + .5) * cell, cell * .46, 0, Math.PI * 2); context.stroke();
        }
      }
      for (const edge of frame.bonds) {
        const a = ids.get(edge.parent), b = ids.get(edge.daughter);
        if (a === undefined || b === undefined) continue;
        const point = (at: number) => {
          let dx = at % GRID_SIZE - center[0]; let dy = Math.floor(at / GRID_SIZE) - center[1];
          if (dx > GRID_SIZE / 2) dx -= GRID_SIZE; if (dx < -GRID_SIZE / 2) dx += GRID_SIZE;
          if (dy > GRID_SIZE / 2) dy -= GRID_SIZE; if (dy < -GRID_SIZE / 2) dy += GRID_SIZE;
          return { x: dx + half, y: dy + half };
        };
        const from = point(a), to = point(b);
        if ([from.x, from.y, to.x, to.y].some(q => q < 0 || q >= span)) continue;
        context.strokeStyle = "#dc8b24"; context.lineWidth = Math.max(2, cell * .13); context.lineCap = "round";
        const dx=to.x-from.x, dy=to.y-from.y, length=Math.hypot(dx,dy); if (!length) continue;
        const inset=.31/length;
        context.beginPath(); context.moveTo(left + (from.x + .5 + inset*dx) * cell, top + (from.y + .5 + inset*dy) * cell); context.lineTo(left + (to.x + .5 - inset*dx) * cell, top + (to.y + .5 - inset*dy) * cell); context.stroke();
      }
    };
    draw();
    const observer = new ResizeObserver(draw); observer.observe(canvas);
    return () => observer.disconnect();
  }, [frame, centerAt, arm.livingDescendants, fork.birth.daughter]);

  return <figure className={styles.macro}>
    <figcaption>{observed ? "Observed change" : "Parent value instead"}<span>generation {frame.world.generation}</span></figcaption>
    <canvas ref={canvasRef} aria-label={`${observed ? "Observed" : "Unchanged"} family close-up at generation ${frame.world.generation}`} />
    <small className={styles.focus}>{caption}</small>
    <div className={styles.macroKey}><span><i className={styles.daughterKey}/> focal daughter</span><span><i className={styles.familyKey}/> living lineage</span></div>
    <p>{daughterAlive ? `Daughter #${fork.birth.daughter} is living` : `Daughter #${fork.birth.daughter} is no longer living`} · attachment now {daughterValue === undefined ? "unavailable" : `${daughterValue}/255`} · daughter bond {bondActive ? "attached" : "not attached"} · {arm.livingDescendants.length} living descendants · Family pieces that grew after a split: {arm.growingPieces} · {frame.world.outcome === "extinct" ? "world extinct" : frame.world.generation >= 180 ? "180-generation horizon reached" : "world still running"}</p>
  </figure>;
}

export default function BondMutationFamily({ birth, before, pausedGeneration, onReturn }: Props) {
  const sectionRef = useRef<HTMLElement>(null);
  const returnRef = useRef<HTMLButtonElement>(null);
  const [fork, setFork] = useState(() => createMutationFork(before, birth));
  const [playing, setPlaying] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => { window.requestAnimationFrame(() => { sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); returnRef.current?.focus(); }); }, []);
  useEffect(() => { if (!playing || fork.ended) return; const timer = window.setInterval(() => setFork(current => stepMutationFork(current)), TICK_MS); return () => window.clearInterval(timer); }, [playing, fork.ended]);
  const advance = () => {
    if (fork.ended) { setPlaying(false); return; }
    setFork(current => stepMutationFork(current));
    setNotice("Both histories advanced by one native generation.");
  };
  const compareToEnd = () => {
    setPlaying(false);
    setFork(current => {
      let next = current;
      for (let generation = 0; generation < 180 && !next.ended; generation++) next = stepMutationFork(next);
      return next;
    });
    setNotice("Both histories advanced together to the first native terminal state or horizon.");
  };
  return <section ref={sectionRef} className={styles.shell} role="region" aria-label="Paired family histories">
    <header className={styles.header}>
      <div><p className={styles.eyebrow}>ONE BIRTH · TWO CONTINUATIONS</p><h2>What changed for this family?</h2><p>Same birth, same generation. Only the daughter’s attachment value changes between the two histories.</p></div>
      <button ref={returnRef} className={styles.return} onClick={() => { setPlaying(false); onReturn(); }}>Return to habitat</button>
    </header>
    <div className={styles.birthLine}>
      <span>generation {birth.generation} · parent #{birth.parent} → daughter #{birth.daughter}</span>
      <strong>{birth.parentValue}/255 <b aria-hidden="true">→</b> {birth.daughterValue}/255</strong>
      <span>Parent present after step: {birth.parentAt === null ? "no" : "yes"} · daughter cell {birth.daughterAt % GRID_SIZE}, {Math.floor(birth.daughterAt / GRID_SIZE)}</span>
      <span>Habitat paused at generation {pausedGeneration}</span>
    </div>
    <div className={styles.pairs}>
      <FamilyMacro fork={fork} observed />
      <FamilyMacro fork={fork} observed={false} />
    </div>
    <div className={styles.controls}>
      <button onClick={() => setPlaying(value => !value)} disabled={fork.ended}>{playing ? "Pause both histories" : "Resume both at 1×"}</button>
      <button onClick={advance} disabled={fork.ended}>Advance both 1 generation</button>
      <button onClick={compareToEnd} disabled={fork.ended}>Compare to native end</button>
      <span>{fork.ended ? `Matched comparison ended at generation ${fork.observed.frame.world.generation}.` : `Both histories · generation ${fork.observed.frame.world.generation} · 1× is one generation per 0.9 s`}</span>
    </div>
    <p className={styles.note}>These are two deterministic paths, not a prediction or a claim that either value is better. Later organism IDs belong to their own history; only branch-local parentage links the family.</p>
    <p className={styles.live} role="status" aria-live="polite">{notice}</p>
  </section>;
}
