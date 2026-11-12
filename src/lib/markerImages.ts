import type mapboxgl from 'mapbox-gl';
import { ICON_PATHS, type IconName } from '../components/kit/iconPaths.js';
import { STATUSES, type Status } from '../data/schema.js';

const SIZE = 36; // css px
const RATIO = 2;

export function stackMarkerId(status: Status, count: number): string {
  return `stack-${status}-${count}`;
}

export function markerId(status: Status, icon: IconName): string {
  return `marker-${status}-${icon}`;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A rounded box in the status colour, a white ring, a white glyph. */
function draw(colour: string, icon: IconName): ImageData {
  const px = SIZE * RATIO;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = px;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.scale(RATIO, RATIO);
  roundRect(ctx, 2, 2, SIZE - 4, SIZE - 4, 8);
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'white';
  ctx.stroke();
  ctx.save();
  ctx.translate(SIZE / 2 - 9, SIZE / 2 - 9);
  ctx.scale(18 / 24, 18 / 24);
  ctx.fillStyle = 'white';
  ctx.fill(new Path2D(ICON_PATHS[icon]), 'evenodd');
  ctx.restore();
  return ctx.getImageData(0, 0, px, px);
}

/** A stack: a peeking second box behind the first, a server glyph, and a count badge. */
function drawStack(colour: string, count: number): ImageData {
  const px = SIZE * RATIO;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = px;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.scale(RATIO, RATIO);
  roundRect(ctx, 7, 1, SIZE - 9, SIZE - 9, 8);
  ctx.fillStyle = colour;
  ctx.globalAlpha = 0.55;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'white';
  ctx.stroke();
  roundRect(ctx, 2, 6, SIZE - 9, SIZE - 9, 8);
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.translate(2 + (SIZE - 9) / 2 - 8, 6 + (SIZE - 9) / 2 - 8);
  ctx.scale(16 / 24, 16 / 24);
  ctx.fillStyle = 'white';
  ctx.fill(new Path2D(ICON_PATHS.server), 'evenodd');
  ctx.restore();
  // Count badge, top right.
  ctx.beginPath();
  ctx.arc(SIZE - 8, 9, 8, 0, Math.PI * 2);
  ctx.fillStyle = 'black';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'white';
  ctx.stroke();
  ctx.fillStyle = 'white';
  ctx.font = '700 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(count), SIZE - 8, 9.5);
  return ctx.getImageData(0, 0, px, px);
}

/** Registers every status and type combination. Safe to call repeatedly. */
export function registerMarkerImages(map: mapboxgl.Map, colours: Record<Status, string>, stackCounts: number[] = []) {
  if (!map.getStyle()) return;
  for (const status of STATUSES) {
    for (const n of stackCounts) {
      const id = stackMarkerId(status, n);
      if (map.hasImage(id)) map.removeImage(id);
      map.addImage(id, drawStack(colours[status], n), { pixelRatio: RATIO });
    }
  }
  for (const status of STATUSES) {
    for (const icon of Object.keys(ICON_PATHS) as IconName[]) {
      const id = markerId(status, icon);
      if (map.hasImage(id)) map.removeImage(id);
      map.addImage(id, draw(colours[status], icon), { pixelRatio: RATIO });
    }
  }
}

export function glyphDataUri(icon: IconName): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path fill-rule='evenodd' fill='white' d='${ICON_PATHS[icon]}'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
