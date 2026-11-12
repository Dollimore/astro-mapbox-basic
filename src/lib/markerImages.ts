import type mapboxgl from 'mapbox-gl';
import { ICON_PATHS, FACILITY_TYPES, FACILITY_TYPE_ICON, type FacilityType } from '../components/kit/iconPaths.js';
import { STATUSES, type Status } from '../data/schema.js';

const SIZE = 28; // CSS px
const RATIO = 2;

export function markerImageId(status: Status, type: FacilityType): string {
  return `pin-${status}-${type}`;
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
export function registerMarkerImages(map: mapboxgl.Map, colours: Record<Status, string>): void {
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
