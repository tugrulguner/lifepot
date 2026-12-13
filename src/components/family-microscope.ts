import type { BondFrame } from "@/game/bond-contract";
import type { MutationFork } from "@/game/bond-mutation";
import { GRID_SIZE } from "@/game/world";
import { roleColor } from "@/game/world-presentation";
import { microscopeBed } from "./microscope-bed";
import { microscopicSprite } from "@/game/microscopic-renderer";

export type FollowStep = { previous: MutationFork; center: number; started: number | null };
export type Division = { parentAt: number; newbornAt: number; newbornId: number };
const span = 5, half = 2;
const wrap = (d: number) => d - GRID_SIZE * Math.round(d / GRID_SIZE);
export function offset(at: number, origin: number) {
  return { x: wrap(at % GRID_SIZE - origin % GRID_SIZE), y: wrap(Math.floor(at / GRID_SIZE) - Math.floor(origin / GRID_SIZE)) };
}

function living(frame: BondFrame) {
  const ids = new Map<number, number>();
  const { occupied, organismId } = frame.world;
  for (let at = 0; at < occupied.length; at++) if (occupied[at]) ids.set(organismId[at], at);
  return ids;
}

function ease(t: number) {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

type Scene = {
  fork: MutationFork; observed: boolean; centerAt: number; highlightCell?: number; preBirth: boolean;
  subjectId?: number; eventMarks?: Division; step?: FollowStep; following: boolean;
};

export function mountMicroscope(canvas: HTMLCanvasElement, scene: Scene) {
  const { fork, observed, centerAt, highlightCell, preBirth, subjectId, eventMarks, step, following } = scene;
  const branch = observed ? "observed" : "unchanged";
  const { frame, livingDescendants } = fork[branch];
  const { world } = frame;
  const ids = living(frame);
  const previous = step?.previous[branch].frame;
  const consecutive = previous?.world.generation === world.generation - 1;
  const before = consecutive ? living(previous) : new Map<number, number>();
  const family = new Set(preBirth ? [] : [fork.birth.daughter, ...livingDescendants]);
  const local = (at: number) => {
    const d = offset(at, centerAt);
    return { x: d.x + half, y: d.y + half };
  };
  const from = offset(step?.center ?? centerAt, centerAt);
  const oldAt = subjectId === undefined ? undefined : before.get(subjectId);
  const liveAt = subjectId === undefined ? undefined : ids.get(subjectId);
  const delta = oldAt !== undefined && liveAt !== undefined && previous
    ? world.energy[liveAt] - previous.world.energy[oldAt] : undefined;
  const death = subjectId === undefined ? undefined : world.events.find(e =>
    e.kind === "death" && e.organismId === subjectId && e.generation === world.generation);
  const meal = subjectId === undefined ? undefined : world.events.find(e =>
    e.kind === "feeding" && e.organismId === subjectId && e.generation === world.generation);
  const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
  // Both histories share camera time and coordinates, never identity or event data.
  let start = consecutive && !preference.matches ? step?.started : null;
  let raf = 0;
  const { bed, dispose } = microscopeBed(frame, centerAt, span + 2, () => paint());
  const paint = () => {
    cancelAnimationFrame(raf);
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = Math.round(Math.min(rect.width, rect.height) * dpr);
    if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
    const context = canvas.getContext("2d"); if (!context) return;
    // Finish the stride against a fixed landmark before panning the lens.
    const ms = start == null ? Infinity : performance.now() - start;
    const stride = ease(ms / 265), pan = ease((ms - 330) / 340);
    const cell = size / dpr / span;
    const left = -from.x * (1 - pan) * cell, top = -from.y * (1 - pan) * cell;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.drawImage(bed, left - cell, top - cell, cell * (span + 2), cell * (span + 2));
    const point = (at: number, id: number) => {
      const p = local(at), old = before.get(id);
      if (old === undefined || stride === 1) return p;
      const d = offset(old, at);
      return { x: p.x + d.x * (1 - stride), y: p.y + d.y * (1 - stride) };
    };
    if (highlightCell !== undefined && subjectId === undefined) {
      context.strokeStyle = "#d04b28"; context.lineWidth = Math.max(2, cell * .08);
      context.setLineDash([cell * .18, cell * .1]);
      context.strokeRect(left + half * cell + 2, top + half * cell + 2, cell - 4, cell - 4);
      context.setLineDash([]);
    }
    for (const edge of frame.bonds) {
      const a = ids.get(edge.parent), b = ids.get(edge.daughter);
      if (a === undefined || b === undefined) continue;
      const p = point(a, edge.parent), q = point(b, edge.daughter);
      if ([p.x, p.y, q.x, q.y].some(v => v < -1 || v >= span + 1)) continue;
      const dx = q.x-p.x, dy = q.y-p.y, length = Math.hypot(dx,dy);
      if (length < .62) continue;
      const inset = .31/length;
      context.strokeStyle = "#dc8b24"; context.lineWidth = Math.max(2, cell * .13); context.lineCap = "round";
      context.beginPath(); context.moveTo(left + (p.x + .5 + inset*dx) * cell, top + (p.y + .5 + inset*dy) * cell);
      context.lineTo(left + (q.x + .5 - inset*dx) * cell, top + (q.y + .5 - inset*dy) * cell); context.stroke();
    }
    // A tapered wake, not a second body. It expires before the next step.
    if (oldAt !== undefined && liveAt !== undefined && oldAt !== liveAt && pan < 1) {
      const origin = local(oldAt), move = offset(liveAt, oldAt);
      context.save();
      context.translate(left + (origin.x + .5) * cell, top + (origin.y + .5) * cell);
      context.rotate(Math.atan2(move.y, move.x));
      const reach = stride * cell * Math.hypot(move.x, move.y);
      context.globalAlpha = .8 * (1 - pan);
      context.beginPath(); context.moveTo(0, 0);
      context.lineTo(reach, -cell * .16); context.lineTo(reach, cell * .16); context.closePath();
      context.fillStyle = "#fff0ad"; context.fill(); context.restore();
    }
    for (const [id, at] of ids) {
      const p = point(at, id);
      const x = left + (p.x + .5) * cell, y = top + (p.y + .5) * cell;
      if (x < -cell || y < -cell || x > cell * (span + 1) || y > cell * (span + 1)) continue;
      const role = world.config.rules?.species[world.ruleSpecies[at] - 1]?.role;
      const color = roleColor(role, "bond"), width = cell * (following ? 1.04 : .9);
      const sprite = microscopicSprite(role, color, id % 12, width, dpr);
      // Only flex on a real stride or meal; no idle drift or implied growth.
      const travel = id === subjectId && oldAt !== undefined ? offset(at, oldAt) : { x: 0, y: 0 };
      const angle = Math.atan2(travel.y, travel.x);
      const stretch = travel.x || travel.y ? .12 * Math.sin(Math.PI * stride) : 0;
      const pulse = meal?.at === at && subjectId === id ? .055 * Math.sin(Math.PI * ease((ms - 265) / 300)) : 0;
      const expansion = eventMarks?.newbornAt === at && eventMarks.newbornId === id ? .78 + .22 * stride : 1;
      context.save(); context.translate(x, y); context.rotate(angle);
      context.scale((1 + stretch + pulse) * expansion, (1 - stretch + pulse) * expansion);
      context.rotate(-angle);
      if (sprite) context.drawImage(sprite, -width/2, -width/2, width, width);
      else { context.fillStyle = color; context.beginPath(); context.arc(0, 0, width * .35, 0, Math.PI * 2); context.fill(); }
      context.restore();
      if (family.has(id) || id === subjectId) {
        context.beginPath(); context.arc(x, y, cell * .46, 0, Math.PI * 2);
        context.strokeStyle = id === fork.birth.daughter ? "#b04c29" : "#276e5a";
        context.lineWidth = Math.max(1.5, cell * .045); context.stroke();
        if (id === subjectId) {
          context.strokeStyle = "#473a1e"; context.lineWidth = cell * .108; context.stroke();
          context.strokeStyle = "#ffda5e"; context.lineWidth = cell * .072; context.stroke();
        }
      }
    }
    if (delta !== undefined && delta !== 0 && subjectId !== undefined && liveAt !== undefined) {
      const p = point(liveAt, subjectId);
      context.save();
      context.translate(left + (p.x + .17) * cell, top + (p.y + .17) * cell);
      const radius = Math.max(7, .173 * cell);
      context.scale(radius, delta > 0 ? radius : -radius);
      context.beginPath(); context.arc(0, 0, 1, 0, Math.PI * 2);
      context.fillStyle = delta > 0 ? "#087046" : "#a13444"; context.fill();
      context.lineWidth = .14; context.strokeStyle = "#fffdf0"; context.stroke();
      context.beginPath(); context.moveTo(0, .52); context.lineTo(0, -.52);
      context.moveTo(-.43, -.05); context.lineTo(0, -.52); context.lineTo(.43, -.05);
      context.lineWidth = .25; context.lineJoin = "round"; context.lineCap = "round"; context.stroke(); context.restore();
    }
    if (death) {
      const p = local(death.at);
      context.save(); context.translate(left + (p.x + .5) * cell, top + (p.y + .5) * cell);
      context.scale(cell, cell); context.beginPath();
      context.moveTo(-.17, -.17); context.lineTo(.17, .17); context.moveTo(-.17, .17); context.lineTo(.17, -.17);
      context.lineCap = "round"; context.lineWidth = .16; context.strokeStyle = "#fffdf0"; context.stroke();
      context.lineWidth = .095; context.strokeStyle = "#633951"; context.stroke(); context.restore();
    }
    // Feeding stays at the event site, independent of net energy or survival.
    if (meal) {
      const { x: dx, y: dy } = local(meal.at);
      if (dx >= 0 && dy >= 0 && dx < span && dy < span) {
        context.save();
        context.translate(left + (dx + .83) * cell, top + (dy + .17) * cell);
        const size = Math.max(7, cell * .173);
        context.scale(size, size);
        context.beginPath(); context.arc(0, 0, 1, 0, Math.PI * 2);
        context.fillStyle = "#005d58"; context.fill(); context.strokeStyle = "#fffbed";
        context.lineWidth = .18; context.stroke();
        // A white inward chevron and grain: a feeding event, not an energy-gain arrow.
        context.beginPath(); context.moveTo(-.57, -.38); context.lineTo(-.15, 0); context.lineTo(-.57, .38);
        context.lineWidth = .25; context.lineCap = "round"; context.lineJoin = "round"; context.stroke();
        context.beginPath(); context.arc(.38, 0, .23, 0, Math.PI * 2); context.fillStyle = "#fffbed"; context.fill();
        context.restore();
      }
    }
    if (eventMarks) {
      const marker = (at: number, shape: "parent" | "newborn") => {
        const { x, y } = local(at);
        if (x < 0 || x >= span || y < 0 || y >= span) return;
        const cx = left + (x + .18) * cell, cy = top + (y + .82) * cell, radius = Math.max(7, cell * .175);
        context.save(); context.strokeStyle = shape === "parent" ? "#163f83" : "#77265f";
        context.fillStyle = "#fffdf0"; context.lineWidth = Math.max(3, cell * .065);
        context.beginPath();
        if (shape === "parent") { context.moveTo(cx, cy-radius); context.lineTo(cx+radius, cy); context.lineTo(cx, cy+radius); context.lineTo(cx-radius, cy); context.closePath(); }
        else { for (let i=0;i<10;i++){const angle=-Math.PI/2+i*Math.PI/5, r=i%2===0?radius:radius*.48; const px=cx+Math.cos(angle)*r,py=cy+Math.sin(angle)*r; if(i===0)context.moveTo(px,py);else context.lineTo(px,py);} context.closePath(); }
        context.fill(); context.stroke(); context.restore();
      };
      marker(eventMarks.parentAt, "parent");
      marker(eventMarks.newbornAt, "newborn");
    }
    if (pan < 1) raf = requestAnimationFrame(paint);
  };
  const settle = () => { start = null; paint(); };
  paint();
  const observer = new ResizeObserver(paint); observer.observe(canvas);
  preference.addEventListener("change", settle);
  return () => {
    cancelAnimationFrame(raf); dispose(); observer.disconnect(); preference.removeEventListener("change", settle);
  };
}