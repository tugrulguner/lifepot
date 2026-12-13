import { GRID_SIZE } from "@/game/world";
import { paintResourceField } from "@/game/microscopic-renderer";
import type { BondFrame } from "@/game/bond-contract";

// One overscan tile on each side lets the camera coast a single native step.
const pitch = 96;
let texture: HTMLImageElement | undefined;

function deposits(ctx: CanvasRenderingContext2D, at: number, stock: number) {
  if (!stock) return;
  // A fixed pattern per world site. Only the amount exposed changes with stock.
  // The grains are a scale for stock, not separate physical food objects.
  const coverage = 17 * Math.sqrt(stock / 255);
  // Scatter within the tile rather than repeating a circular stencil. This
  // coordinate hash never consumes an engine draw or depends on generation.
  const sample = (k: number) => {
    let n = Math.imul(at + 1, 0x45d9f3b) ^ Math.imul(k + 1, 0x9e3779b1);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < coverage; i++) {
    const a = sample(4*i) * Math.PI;
    const x = .075 + .85 * sample(4*i + 1), y = .075 + .85 * sample(4*i + 2);
    const size = (.019 + .021 * sample(4*i + 3)) * Math.min(1, coverage - i);
    ctx.beginPath(); ctx.ellipse(x, y, size * 1.6, size, a, 0, Math.PI * 2);
    ctx.fillStyle = i % 3 ? "#228457" : "#33764a"; ctx.fill(); ctx.lineWidth = .009; ctx.strokeStyle = "#ecffd5ad"; ctx.stroke();
    ctx.beginPath(); ctx.arc(x - .32 * size, y - .32 * size, .47 * size, 0, Math.PI * 2);
    ctx.fillStyle = "#e1f28c"; ctx.fill();
  }
}

export function microscopeBed(frame: BondFrame, center: number, span: number, refresh: () => void) {
  const bed = document.createElement("canvas");
  bed.width = bed.height = pitch * span;
  const ctx = bed.getContext("2d");
  const { resources, hazards } = frame.world;
  const cx = center % GRID_SIZE, cy = Math.floor(center / GRID_SIZE);
  const left = cx - Math.floor(span / 2), top = cy - Math.floor(span / 2);
  if (!texture) {
    texture = new Image(); texture.src = "/art/lens-bed.webp";
  }
  const material = texture;
  function render() {
    if (!ctx) return;
    paintResourceField(ctx, 0, bed.width / GRID_SIZE, bed.height / GRID_SIZE, bed.width, bed.height,
      resources, hazards, false, { x: cx + .5, y: cy + .5, span }, { reduceCosmeticGrain: true });
    ctx.save(); ctx.scale(pitch, pitch);
    if (material.complete && material.naturalWidth) {
      // Neutral relief repeats every five world cells, including across the seam.
      ctx.save(); ctx.globalCompositeOperation = "soft-light"; ctx.globalAlpha = .72;
      for (let y = Math.floor(top/5)*5; y < top + span; y += 5) {
        for (let x = Math.floor(left/5)*5; x < left + span; x += 5) {
          ctx.drawImage(material, x-left, y-top, 5, 5);
        }
      }
      ctx.restore();
    }
    for (let j = 0; j < span; j++) for (let i = 0; i < span; i++) {
      const x = (left + i + GRID_SIZE) % GRID_SIZE, y = (top + j + GRID_SIZE) % GRID_SIZE;
      const at = y * GRID_SIZE + x;
      ctx.save(); ctx.translate(i, j);
      deposits(ctx, at, resources[at]);
      ctx.restore();
    }
    ctx.restore();
  }
  render();
  const reload = () => { render(); refresh(); };
  if (!material.complete) material.addEventListener("load", reload, { once: true });
  return { bed, dispose: () => material.removeEventListener("load", reload) };
}