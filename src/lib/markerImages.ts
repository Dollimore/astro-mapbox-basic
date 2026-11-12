import type mapboxgl from 'mapbox-gl';
import { ICON_PATHS, FACILITY_TYPES, FACILITY_TYPE_ICON, type FacilityType } from '../components/kit/iconPaths.js';
import { STATUSES, type Status } from '../data/schema.js';

const SIZE = 28; // CSS px
const RATIO = 2;

export function markerImageId(status: Status, type: FacilityType): string {
  return `pin-${status}-${type}`;
}

/** Stack marker image id. Count is part of the id because the badge is baked in. */
export function stackMarkerId(status: Status, count: number): string {
  return `stack-${status}-${count}`;
}

function drawStack(colour: string, count: number): ImageData {
  const size = 38;
  const px = size * RATIO;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = px;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(RATIO, RATIO);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'white';

  // Second box peeking out behind, up and to the right.
  ctx.beginPath();
  ctx.roundRect(10, 3, 24, 24, 7);
  ctx.fillStyle = colour;
  ctx.globalAlpha = 0.55;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.stroke();

  // Front box.
  ctx.beginPath();
  ctx.roundRect(4, 9, 24, 24, 7);
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.stroke();

  // Three bars: a campus of buildings.
  ctx.fillStyle = 'white';
  for (let i = 0; i < 3; i++) ctx.fillRect(10, 16 + i * 5, 12, 2.5);

  // Count badge.
  ctx.beginPath();
  ctx.arc(30, 9, 7.5, 0, Math.PI * 2);
  ctx.fillStyle = 'black';
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'white';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(count > 99 ? '99+' : String(count), 30, 9.5);

  return ctx.getImageData(0, 0, px, px);
}

function draw(colour: string, iconPath: string): ImageData {
  const px = SIZE * RATIO;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = px;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(RATIO, RATIO);

  // Rounded box in the status colour, with a white ring.
  ctx.beginPath();
  ctx.roundRect(2, 2, SIZE - 4, SIZE - 4, 7);
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'white';
  ctx.stroke();

  // White glyph, 24-grid scaled into the box.
  const g = 15;
  ctx.save();
  ctx.translate((SIZE - g) / 2, (SIZE - g) / 2);
  ctx.scale(g / 24, g / 24);
  ctx.fillStyle = 'white';
  ctx.fill(new Path2D(iconPath));
  ctx.restore();

  return ctx.getImageData(0, 0, px, px);
}

/**
 * Registers every status x type combination. Replaces existing images so a
 * palette change repaints. Safe to call on a live map only.
 */
export function registerMarkerImages(
  map: mapboxgl.Map,
  colours: Record<Status, string>,
  stacks: Array<{ status: Status; count: number }> = [],
): void {
  for (const { status, count } of stacks) {
    const id = stackMarkerId(status, count);
    if (map.hasImage(id)) map.removeImage(id);
    map.addImage(id, drawStack(colours[status], count), { pixelRatio: RATIO });
  }
  for (const status of STATUSES) {
    for (const type of FACILITY_TYPES) {
      const id = markerImageId(status, type);
      const img = draw(colours[status], ICON_PATHS[FACILITY_TYPE_ICON[type]]);
      if (map.hasImage(id)) map.removeImage(id);
      map.addImage(id, img, { pixelRatio: RATIO });
    }
  }
}

export function markerImagesRegistered(map: mapboxgl.Map): boolean {
  return map.hasImage(markerImageId(STATUSES[0], FACILITY_TYPES[0]));
}
