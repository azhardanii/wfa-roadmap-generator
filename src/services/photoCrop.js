export const DEFAULT_CROP = { x: 50, y: 50, zoom: 1 };
export const MAX_ZOOM = 3;

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export function cleanCrop(crop) {
  const x = Number(crop?.x);
  const y = Number(crop?.y);
  const zoom = Number(crop?.zoom);
  return {
    x: Number.isFinite(x) ? clamp(x, 0, 100) : DEFAULT_CROP.x,
    y: Number.isFinite(y) ? clamp(y, 0, 100) : DEFAULT_CROP.y,
    zoom: Number.isFinite(zoom) ? clamp(zoom, 1, MAX_ZOOM) : DEFAULT_CROP.zoom
  };
}

export function isSquareish(w, h, tolerance = 0.03) {
  if (!w || !h) return true;
  return Math.abs(w / h - 1) <= tolerance;
}

export function coverSize(w, h, aspect = 1, zoom = 1) {
  const r = w && h ? w / h : 1;
  const width = (r >= aspect ? (r / aspect) * 100 : 100) * zoom;
  const height = (r >= aspect ? 100 : (aspect / r) * 100) * zoom;
  return { width, height };
}

export function cropImageStyle(w, h, crop, aspect = 1) {
  const c = cleanCrop(crop);
  const { width, height } = coverSize(w, h, aspect, c.zoom);
  return {
    position: 'absolute',
    width: `${width}%`,
    height: `${height}%`,
    left: `${-((width - 100) * c.x) / 100}%`,
    top: `${-((height - 100) * c.y) / 100}%`,
    maxWidth: 'none'
  };
}

export function panCrop(crop, dxPx, dyPx, frameW, frameH, w, h, aspect = 1) {
  const c = cleanCrop(crop);
  const { width, height } = coverSize(w, h, aspect, c.zoom);
  const spareX = (frameW * (width - 100)) / 100;
  const spareY = (frameH * (height - 100)) / 100;
  return {
    ...c,
    x: spareX > 0 ? clamp(c.x - (dxPx / spareX) * 100, 0, 100) : 50,
    y: spareY > 0 ? clamp(c.y - (dyPx / spareY) * 100, 0, 100) : 50
  };
}
