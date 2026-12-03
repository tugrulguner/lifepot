"use client";

import { useEffect, useRef } from "react";
import { GRID_SIZE, type SimulationState } from "@/game/world";
import type { FoodFamilyFork, FoodForkArm } from "@/game/food-family-fork";
import { roleColor } from "@/game/world-presentation";
import { microscopicSprite, paintResourceField } from "@/game/microscopic-renderer";
import { organismSprite, paintOrganism } from "@/game/organism-glyphs";
import styles from "./FoodFamilyForkPanel.module.css";

const BOARD_SIZE = 600;
const PAD = 18;

function BranchBoard({ arm, fork, label }: { arm: FoodForkArm; fork: FoodFamilyFork; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current;
    const context = node?.getContext("2d");
    if (!node || !context) return;
    const width = node.width, height = node.height;
    const cellWidth = (width - PAD * 2) / GRID_SIZE, cellHeight = (height - PAD * 2) / GRID_SIZE;
    const pitch = Math.min(cellWidth, cellHeight);
    context.fillStyle = "#9baba4";
    context.fillRect(0, 0, width, height);
    paintResourceField(context, PAD, cellWidth, cellHeight, width, height, arm.world.resources, arm.world.hazards, false);

    const patch = new Set(fork.patch);
    context.fillStyle = "rgba(255, 213, 104, .25)";
    for (const cell of patch) {
      context.fillRect(PAD + (cell % GRID_SIZE) * cellWidth, PAD + Math.floor(cell / GRID_SIZE) * cellHeight, cellWidth, cellHeight);
    }

    context.save();
    context.beginPath();
    context.rect(PAD, PAD, width - PAD * 2, height - PAD * 2);
    context.clip();
    for (let i = 0; i < arm.world.guild.length; i++) {
      if (!arm.world.guild[i]) continue;
      const species = arm.world.config.rules?.species[arm.world.ruleSpecies[i] - 1];
      const color = roleColor(species?.role, species?.id ?? "");
      const x = i % GRID_SIZE, y = Math.floor(i / GRID_SIZE);
      const cx = PAD + (x + .5) * cellWidth, cy = PAD + (y + .5) * cellHeight;
      const family = arm.familyIds.has(arm.world.organismId[i]);
      const sprite = microscopicSprite(species?.role, color, arm.world.organismId[i] % 12, pitch, 1)
        ?? organismSprite(species?.role, color, pitch, 1, 1);
      for (const wrapX of [-GRID_SIZE, 0, GRID_SIZE]) for (const wrapY of [-GRID_SIZE, 0, GRID_SIZE]) {
        const px = cx + wrapX * cellWidth, py = cy + wrapY * cellHeight;
        if (px + pitch < PAD || py + pitch < PAD || px - pitch > width - PAD || py - pitch > height - PAD) continue;
        if (sprite) context.drawImage(sprite, px - pitch * .59, py - pitch * .59, pitch * 1.18, pitch * 1.18);
        else paintOrganism(context, species?.role, color, px, py, pitch, 1);
        if (family) {
          context.beginPath(); context.arc(px, py, pitch * .43, 0, Math.PI * 2);
          context.strokeStyle = "#07100f"; context.lineWidth = Math.max(2, pitch * .18); context.stroke();
          context.beginPath(); context.arc(px, py, pitch * .43, 0, Math.PI * 2);
          context.strokeStyle = "#ffd66b"; context.lineWidth = Math.max(1.2, pitch * .1); context.stroke();
        }
      }
    }
    context.restore();

    // Outline the exact (possibly edge-wrapping) set of cells used for food input.
    context.beginPath();
    for (const cell of patch) {
      const x = cell % GRID_SIZE, y = Math.floor(cell / GRID_SIZE), left = PAD + x * cellWidth, top = PAD + y * cellHeight;
      if (!patch.has(y * GRID_SIZE + (x + GRID_SIZE - 1) % GRID_SIZE)) { context.moveTo(left, top); context.lineTo(left, top + cellHeight); }
      if (!patch.has(y * GRID_SIZE + (x + 1) % GRID_SIZE)) { context.moveTo(left + cellWidth, top); context.lineTo(left + cellWidth, top + cellHeight); }
      if (!patch.has(((y + GRID_SIZE - 1) % GRID_SIZE) * GRID_SIZE + x)) { context.moveTo(left, top); context.lineTo(left + cellWidth, top); }
      if (!patch.has(((y + 1) % GRID_SIZE) * GRID_SIZE + x)) { context.moveTo(left, top + cellHeight); context.lineTo(left + cellWidth, top + cellHeight); }
    }
    context.strokeStyle = "#07100f"; context.lineWidth = 5; context.stroke();
    context.strokeStyle = "#ffd66b"; context.lineWidth = 2.5; context.stroke();
  }, [arm, fork]);
  return <canvas className={styles.board} ref={canvas} width={BOARD_SIZE} height={BOARD_SIZE} role="img" aria-label={`${label} branch board, generation ${arm.world.generation}; living family members have gold rings; measured food patch has gold outline`} />;
}

function aliveFamilyCount(arm: FoodForkArm) {
  let total = 0;
  for (let i = 0; i < arm.world.guild.length; i++) if (arm.world.guild[i] && arm.familyIds.has(arm.world.organismId[i])) total++;
  return total;
}

function Branch({ arm, fork, label, fed }: { arm: FoodForkArm; fork: FoodFamilyFork; label: string; fed: boolean }) {
  const pulseActive = fed && !fork.done && fork.elapsed < 6;
  return <article className={styles.branch} aria-label={`${label} branch`}>
    <h3>{label} branch</h3>
    <p className={styles.branchGeneration}>Generation <strong data-branch-generation="true">{arm.world.generation}</strong></p>
    <BranchBoard arm={arm} fork={fork} label={label} />
    <dl>
      <div><dt>Births since fork</dt><dd>{arm.births}</dd></div>
      <div><dt>New family members alive</dt><dd>{arm.livingDescendants}</dd></div>
      <div><dt>Family alive</dt><dd>{aliveFamilyCount(arm)}</dd></div>
      <div><dt>Food in marked patch</dt><dd>{arm.patchFood.toFixed(1)}</dd></div>
      <div><dt>Actual food added</dt><dd>{arm.addedFood.toFixed(1)}</dd></div>
      <div><dt>Food pulse</dt><dd>{pulseActive ? "On · up to 4 per cell" : "Off"}</dd></div>
    </dl>
  </article>;
}

export function FoodFamilyForkEntry({ disabled, onRun }: { disabled: boolean; onRun: () => void }) {
  return <section className={styles.entry} aria-label="Temporary food comparison"><p>Compare this fixed world with and without a short local food addition. Uses the selected grazer or a living grazer if needed.</p><button type="button" data-food-family-fork-entry="true" disabled={disabled} onClick={onRun}>Compare local food</button></section>;
}

export function FoodFamilyForkView({ fork, paused, onTogglePlayback, onStep, onReturn }: { fork: FoodFamilyFork; paused: boolean; onTogglePlayback: () => void; onStep: () => void; onReturn: () => void }) {
  const rules = fork.unchanged.world.config.rules;
  return <section className={styles.panel} aria-label="Food-family fork comparison" data-testid="food-family-fork" data-food-family-fork="true" tabIndex={-1}>
    <header><div><p className={styles.kicker}>SAME FIXED WORLD · SAME STARTING MOMENT</p><h2>Local food comparison</h2><p>Founder grazer #{fork.founderId} · started at generation {fork.originGeneration}. This compares two runs of this setup; it is not evidence of a general advantage.</p></div><button type="button" onClick={onReturn}>Return to original world</button></header>
    <div className={styles.controls}>
      <p>{paused ? "Paused" : "Playing at 1×"} · generation {fork.originGeneration + fork.elapsed} · {fork.elapsed} of up to 18 generations{fork.done ? " · comparison complete" : ""}</p>
      <div><button type="button" onClick={onTogglePlayback} disabled={fork.done}>{paused ? "Play · 1×" : "Pause comparison"}</button><button type="button" onClick={onStep} disabled={!paused || fork.done}>Step both branches once</button></div>
    </div>
    <table className={styles.scorecard} aria-label="Family outcomes at the same generation"><thead><tr><th scope="col">Family at Gen {fork.unchanged.world.generation}</th><th scope="col">Unchanged</th><th scope="col">Food added</th></tr></thead><tbody>
      <tr><th scope="row">Births since fork</th><td>{fork.unchanged.births}</td><td>{fork.fed.births}</td></tr>
      <tr><th scope="row">New descendants alive</th><td>{fork.unchanged.livingDescendants}</td><td>{fork.fed.livingDescendants}</td></tr>
    </tbody></table>
    <div className={styles.branches}>
      <Branch arm={fork.unchanged} fork={fork} label="Unchanged" fed={false} />
      <Branch arm={fork.fed} fork={fork} label="Food added" fed />
    </div>
    <div className={styles.legend} aria-label="Board legend">
      <strong>Board key</strong><span><i className={styles.foodPatch} />Marked 3×3 food patch</span><span><i className={styles.familyRing} />Living members of the founder family</span><span><i className={styles.foodField} />Measured food, native habitat texture</span>
      {rules?.species.map(species => <span key={species.id}><i className={styles.speciesKey} style={{ backgroundColor: roleColor(species.role, species.id) }} />{species.role} · {species.id}</span>)}
    </div>
    <p className={styles.note}>Food is added only in the marked 3×3 area of the food-added branch, up to 4 units per cell for the first 6 steps. Both branches keep running their normal world rules. The comparison ends after 18 steps or when either branch ends. Zero births and no difference are possible.</p>
  </section>;
}

export function isLivingGrazer(state: SimulationState, index: number) {
  if (!state.guild[index]) return false;
  const species = state.config.rules?.species[state.ruleSpecies[index] - 1];
  return species?.role === "grazer";
}
