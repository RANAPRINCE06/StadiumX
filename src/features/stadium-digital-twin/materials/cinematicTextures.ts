import * as THREE from 'three';

/**
 * Pure procedural PBR CanvasTexture library for StadiumX's AAA Cinematic 3D Explorer.
 * Zero external network dependencies; safely returns null in Node/SSR/test environments.
 * Every created texture is disposed via `dispose()` when the scene unmounts.
 */

export interface CinematicTextureSet {
  readonly mowedOutfield: THREE.CanvasTexture | null;
  readonly pitchClay: THREE.CanvasTexture | null;
  readonly ledRibbon: THREE.CanvasTexture | null;
  readonly solarPanelGrid: THREE.CanvasTexture | null;
  readonly ptfeMembrane: THREE.CanvasTexture | null;
  readonly crimsonRoofSeam: THREE.CanvasTexture | null;
  readonly scoreboard: THREE.CanvasTexture | null;
  readonly concreteArchitectural: THREE.CanvasTexture | null;
  readonly dispose: () => void;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  opts?: { repeatX?: number; repeatY?: number; srgb?: boolean },
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (opts?.repeatX || opts?.repeatY) {
    tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  }
  tex.anisotropy = 4;
  tex.colorSpace = opts?.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildMowedOutfield(primaryHex: string, stripeHex: string): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 512);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 512, 512);

  // Crisp parallel mowing bands
  const bands = 16;
  const bandW = 512 / bands;
  for (let i = 0; i < bands; i += 2) {
    ctx.fillStyle = stripeHex;
    ctx.fillRect(i * bandW, 0, bandW, 512);
  }

  // Cross-mow subtle diamond sheen
  ctx.globalAlpha = 0.08;
  for (let i = 0; i < bands; i += 2) {
    ctx.fillStyle = '#0F2E14';
    ctx.fillRect(0, i * bandW, 512, bandW);
  }

  // Deterministic subtle organic turf grain
  ctx.globalAlpha = 0.14;
  for (let i = 0; i < 4200; i++) {
    const x = (i * 197 + 13) % 512;
    const y = (i * 311 + 47) % 512;
    ctx.fillStyle = i % 3 === 0 ? '#9AE69A' : '#183C1E';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;

  // Subtle lush dark radial vignette toward outer apron
  const grad = ctx.createRadialGradient(256, 256, 120, 256, 256, 256);
  grad.addColorStop(0, 'rgba(255,255,255,0.06)');
  grad.addColorStop(1, 'rgba(8,24,12,0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  return finalizeTexture(c, { repeatX: 1, repeatY: 1 });
}

function buildPitchClay(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 512);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#B99B6D');
  grad.addColorStop(0.5, '#D4B98C');
  grad.addColorStop(1, '#B89A6B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle rolled clay speckles & bowler footmark darkening
  ctx.globalAlpha = 0.18;
  for (let i = 0; i < 1800; i++) {
    const x = (i * 73 + 11) % 256;
    const y = (i * 149 + 29) % 512;
    ctx.fillStyle = i % 2 === 0 ? '#8E7148' : '#E7D4AF';
    ctx.fillRect(x, y, 2, 3);
  }
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = '#7C623D';
  ctx.beginPath();
  ctx.ellipse(128, 74, 34, 46, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(128, 438, 34, 46, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 1;
  // Crisp white bowling & popping creases
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(28, 52);
  ctx.lineTo(228, 52);
  ctx.moveTo(28, 86);
  ctx.lineTo(228, 86);
  ctx.moveTo(28, 426);
  ctx.lineTo(228, 426);
  ctx.moveTo(28, 460);
  ctx.lineTo(228, 460);
  ctx.stroke();

  return finalizeTexture(c, { repeatX: 1, repeatY: 1 });
}

function buildLedRibbon(accentHex: string): THREE.CanvasTexture | null {
  const c = makeCanvas(1024, 96);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#07111F';
  ctx.fillRect(0, 0, 1024, 96);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 1024, 10);
  ctx.fillRect(0, 86, 1024, 10);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  const msg = 'STADIUMX  •  LIVE 3D DIGITAL TWIN  •  ESTIMATED REFERENCE  •  ';
  ctx.fillText(msg + msg, 18, 49);

  return finalizeTexture(c, { repeatX: 10, repeatY: 1 });
}

function buildSolarPanelGrid(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 512);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#0F1C3F';
  ctx.fillRect(0, 0, 512, 512);

  const cols = 8;
  const rows = 12;
  const cw = 512 / cols;
  const rh = 512 / rows;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const grad = ctx.createLinearGradient(col * cw, r * rh, (col + 1) * cw, (r + 1) * rh);
      grad.addColorStop(0, '#14295C');
      grad.addColorStop(0.5, '#1D3E84');
      grad.addColorStop(1, '#0E2049');
      ctx.fillStyle = grad;
      ctx.fillRect(col * cw + 2, r * rh + 2, cw - 4, rh - 4);
      ctx.strokeStyle = 'rgba(186,230,253,0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(col * cw + 2, r * rh + 2, cw - 4, rh - 4);
    }
  }

  return finalizeTexture(c, { repeatX: 4, repeatY: 2 });
}

function buildPtfeMembrane(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 256);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#F2F5F9';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle architectural tension panel seams
  for (let x = 0; x < 512; x += 32) {
    ctx.fillStyle = 'rgba(148,163,184,0.22)';
    ctx.fillRect(x, 0, 2, 256);
    const sheen = ctx.createLinearGradient(x, 0, x + 32, 0);
    sheen.addColorStop(0, 'rgba(255,255,255,0.28)');
    sheen.addColorStop(0.5, 'rgba(203,213,225,0.12)');
    sheen.addColorStop(1, 'rgba(255,255,255,0.18)');
    ctx.fillStyle = sheen;
    ctx.fillRect(x + 2, 0, 30, 256);
  }

  return finalizeTexture(c, { repeatX: 6, repeatY: 2 });
}

function buildCrimsonRoofSeam(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 256);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#8F1D1D';
  ctx.fillRect(0, 0, 512, 256);

  for (let x = 0; x < 512; x += 16) {
    ctx.fillStyle = '#5F1111';
    ctx.fillRect(x, 0, 3, 256);
    ctx.fillStyle = '#B82B2B';
    ctx.fillRect(x + 3, 0, 4, 256);
  }
  return finalizeTexture(c, { repeatX: 6, repeatY: 2 });
}

function buildScoreboard(code: string, name: string, accentHex: string): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 256);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#060A12';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 240);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(code, 256, 72);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(name.slice(0, 22).toUpperCase(), 256, 134);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 18px monospace';
  ctx.fillText('3D REFERENCE • NON-BOOKABLE VIEW', 256, 196);

  return finalizeTexture(c, { repeatX: 1, repeatY: 1 });
}

function buildConcreteArchitectural(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 256);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#BCC5D1';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(71,85,105,0.2)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  ctx.globalAlpha = 0.08;
  for (let i = 0; i < 2000; i++) {
    const x = (i * 97 + 19) % 256;
    const y = (i * 53 + 7) % 256;
    ctx.fillStyle = i % 2 === 0 ? '#1E293B' : '#FFFFFF';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;
  return finalizeTexture(c, { repeatX: 6, repeatY: 2 });
}

export function createCinematicStadiumTextures(params: {
  code: string;
  name: string;
  grassPrimaryColor: string;
  grassStripeColor: string;
  accentColor: string;
}): CinematicTextureSet {
  const mowedOutfield = buildMowedOutfield(params.grassPrimaryColor, params.grassStripeColor);
  const pitchClay = buildPitchClay();
  const ledRibbon = buildLedRibbon(params.accentColor);
  const solarPanelGrid = buildSolarPanelGrid();
  const ptfeMembrane = buildPtfeMembrane();
  const crimsonRoofSeam = buildCrimsonRoofSeam();
  const scoreboard = buildScoreboard(params.code, params.name, params.accentColor);
  const concreteArchitectural = buildConcreteArchitectural();

  return {
    mowedOutfield,
    pitchClay,
    ledRibbon,
    solarPanelGrid,
    ptfeMembrane,
    crimsonRoofSeam,
    scoreboard,
    concreteArchitectural,
    dispose: () => {
      mowedOutfield?.dispose();
      pitchClay?.dispose();
      ledRibbon?.dispose();
      solarPanelGrid?.dispose();
      ptfeMembrane?.dispose();
      crimsonRoofSeam?.dispose();
      scoreboard?.dispose();
      concreteArchitectural?.dispose();
    },
  };
}
