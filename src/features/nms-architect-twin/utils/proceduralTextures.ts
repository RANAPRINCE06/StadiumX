import * as THREE from 'three';

/**
 * Generates crisp procedural Three.js CanvasTextures & PBR surface micro-bump maps
 * for Narendra Modi Stadium without external network requests. Safely returns null
 * in non-DOM test/SSR environments.
 */

function createCanvas(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export interface NmsProceduralTextureSet {
  outfieldGrassTexture: THREE.CanvasTexture | null;
  turfBumpTexture: THREE.CanvasTexture | null;
  pitchSquareTexture: THREE.CanvasTexture | null;
  ptfeMembraneTexture: THREE.CanvasTexture | null;
  perimeterLedTexture: THREE.CanvasTexture | null;
  plazaPaverTexture: THREE.CanvasTexture | null;
  concreteBumpTexture: THREE.CanvasTexture | null;
  brushedSteelBumpTexture: THREE.CanvasTexture | null;
  louverCladdingTexture: THREE.CanvasTexture | null;
  concourseSignConcessionTexture: THREE.CanvasTexture | null;
  concourseSignRestroomTexture: THREE.CanvasTexture | null;
  concourseMenuBoardTexture: THREE.CanvasTexture | null;
  sectionDirectoryTexture: THREE.CanvasTexture | null;
  vomitoryPortalSignTexture: THREE.CanvasTexture | null;
  rubberWalkwayTexture: THREE.CanvasTexture | null;
  exitSignTexture: THREE.CanvasTexture | null;
  gateBannerTexture: THREE.CanvasTexture | null;
  scoreboardDisplayTexture: THREE.CanvasTexture | null;
  parkingAsphaltTexture: THREE.CanvasTexture | null;
  dispose: () => void;
}

export function createNmsProceduralTextures(): NmsProceduralTextureSet {
  const outfieldGrassTexture = buildOutfieldGrassTexture();
  const turfBumpTexture = buildTurfBumpTexture();
  const pitchSquareTexture = buildPitchSquareTexture();
  const ptfeMembraneTexture = buildPtfeMembraneTexture();
  const perimeterLedTexture = buildPerimeterLedTexture();
  const plazaPaverTexture = buildPlazaPaverTexture();
  const concreteBumpTexture = buildConcreteBumpTexture();
  const brushedSteelBumpTexture = buildBrushedSteelBumpTexture();
  const louverCladdingTexture = buildLouverCladdingTexture();
  const concourseSignConcessionTexture = buildSignTexture(
    'FOOD & BEVERAGE',
    '#064e3b',
    '#34d399',
    '#ecfdf5',
  );
  const concourseSignRestroomTexture = buildSignTexture(
    'RESTROOMS • ACCESS',
    '#0f172a',
    '#38bdf8',
    '#f8fafc',
  );
  const concourseMenuBoardTexture = buildSignTexture(
    'CONCOURSE GRILL • HYDRATION',
    '#0f172a',
    '#f59e0b',
    '#f8fafc',
  );
  const sectionDirectoryTexture = buildSignTexture(
    'BLOCKS N • E • S • W  ↑',
    '#111827',
    '#e85d1a',
    '#f8fafc',
  );
  const vomitoryPortalSignTexture = buildSignTexture(
    'BOWL ACCESS • SEATING',
    '#090d16',
    '#10b981',
    '#d1fae5',
  );
  const rubberWalkwayTexture = buildRubberWalkwayTexture();
  const exitSignTexture = buildSignTexture('EXIT →', '#052e16', '#22c55e', '#dcfce7');
  const gateBannerTexture = buildSignTexture(
    'GATE ENTRY • SCAN PASS',
    '#0b1324',
    '#f59e0b',
    '#fef3c7',
  );
  const scoreboardDisplayTexture = buildScoreboardDisplayTexture();
  const parkingAsphaltTexture = buildParkingAsphaltTexture();

  const all = [
    outfieldGrassTexture,
    turfBumpTexture,
    pitchSquareTexture,
    ptfeMembraneTexture,
    perimeterLedTexture,
    plazaPaverTexture,
    concreteBumpTexture,
    brushedSteelBumpTexture,
    louverCladdingTexture,
    concourseSignConcessionTexture,
    concourseSignRestroomTexture,
    concourseMenuBoardTexture,
    sectionDirectoryTexture,
    vomitoryPortalSignTexture,
    rubberWalkwayTexture,
    exitSignTexture,
    gateBannerTexture,
    scoreboardDisplayTexture,
    parkingAsphaltTexture,
  ];

  return {
    outfieldGrassTexture,
    turfBumpTexture,
    pitchSquareTexture,
    ptfeMembraneTexture,
    perimeterLedTexture,
    plazaPaverTexture,
    concreteBumpTexture,
    brushedSteelBumpTexture,
    louverCladdingTexture,
    concourseSignConcessionTexture,
    concourseSignRestroomTexture,
    concourseMenuBoardTexture,
    sectionDirectoryTexture,
    vomitoryPortalSignTexture,
    rubberWalkwayTexture,
    exitSignTexture,
    gateBannerTexture,
    scoreboardDisplayTexture,
    parkingAsphaltTexture,
    dispose: () => {
      all.forEach((tex) => tex?.dispose());
    },
  };
}

function buildConcreteBumpTexture(): THREE.CanvasTexture | null {
  const canvas = createCanvas(256, 256);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  // Architectural precast formwork seams & tie-bolt dimples
  ctx.strokeStyle = '#5c5c5c';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  for (let i = 0; i < 1600; i++) {
    const x = (i * 89) % 254;
    const y = (i * 151) % 254;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.14)';
    ctx.fillRect(x, y, 2, 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(16, 16);
  return texture;
}

function buildBrushedSteelBumpTexture(): THREE.CanvasTexture | null {
  const canvas = createCanvas(256, 256);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#848484';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, 256, 1);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 12);
  return texture;
}

function buildTurfBumpTexture(): THREE.CanvasTexture | null {
  const canvas = createCanvas(256, 256);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#7c7c7c';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 4200; i++) {
    const x = (i * 53) % 255;
    const y = (i * 137) % 255;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.22)';
    ctx.fillRect(x, y, 1, 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(18, 18);
  return texture;
}

function buildLouverCladdingTexture(): THREE.CanvasTexture | null {
  const canvas = createCanvas(512, 256);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#2d3748';
  ctx.fillRect(0, 0, 512, 256);

  // Architectural slotted metal cassettes + panel shadow gaps
  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, y, 512, 8);
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, y + 8, 512, 4);
  }
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  for (let x = 0; x <= 512; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function buildSignTexture(
  label: string,
  bgHex: string,
  accentHex: string,
  textHex: string,
): THREE.CanvasTexture | null {
  const canvas = createCanvas(512, 128);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 116);

  ctx.fillStyle = accentHex;
  ctx.fillRect(16, 20, 12, 88);

  ctx.fillStyle = textHex;
  ctx.font = 'bold 38px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 266, 65);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildScoreboardDisplayTexture(): THREE.CanvasTexture | null {
  const canvas = createCanvas(1024, 384);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 1024, 384);
  grad.addColorStop(0, '#07101f');
  grad.addColorStop(0.5, '#0b1d2e');
  grad.addColorStop(1, '#07101f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 384);

  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 1004, 364);

  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('NARENDRA MODI STADIUM • MOTERA, AHMEDABAD', 512, 82);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 74px sans-serif';
  ctx.fillText('ARCHITECTURAL TWIN', 512, 185);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 30px monospace';
  ctx.fillText('CAPACITY 132,000 (ESTIMATED VISUALIZATION)', 512, 275);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '24px monospace';
  ctx.fillText('11-STRIP CENTRAL SQUARE • 360° PTFE CANOPY • ZERO MAST HALO', 512, 330);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildParkingAsphaltTexture(): THREE.CanvasTexture | null {
  const canvas = createCanvas(512, 512);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#1f2630';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(226,232,240,0.45)';
  ctx.lineWidth = 4;
  for (let x = 32; x <= 480; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 28);
    ctx.lineTo(x, 196);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x, 316);
    ctx.lineTo(x, 484);
    ctx.stroke();
  }
  ctx.strokeStyle = '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(16, 256);
  ctx.lineTo(496, 256);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 2);
  return texture;
}

function buildOutfieldGrassTexture(): THREE.CanvasTexture | null {
  const canvas = createCanvas(1024, 1024);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = 512;
  const cy = 512;

  ctx.fillStyle = '#1b6d34';
  ctx.fillRect(0, 0, 1024, 1024);

  const ringCount = 28;
  for (let i = ringCount; i >= 1; i--) {
    const r = (i / ringCount) * 510;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? '#20823e' : '#18642e';
    ctx.fill();
  }

  ctx.globalAlpha = 0.24;
  const stripeCount = 36;
  const stripeW = 1024 / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#4ade80' : '#0f4720';
    ctx.fillRect(i * stripeW, 0, stripeW, 1024);
  }
  ctx.globalAlpha = 0.12;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#86efac' : '#052e16';
    ctx.fillRect(0, i * stripeW, 1024, stripeW);
  }
  ctx.globalAlpha = 1;

  for (let i = 0; i < 8500; i++) {
    const x = ((i * 73) % 1021) + 1;
    const y = ((i * 197) % 1019) + 1;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(134,239,172,0.07)' : 'rgba(5,46,22,0.10)';
    ctx.fillRect(x, y, 2, 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function buildPitchSquareTexture(): THREE.CanvasTexture | null {
  const canvas = createCanvas(1024, 1024);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#5c7842';
  ctx.fillRect(0, 0, 1024, 1024);

  const strips = 11;
  const marginX = 56;
  const usableW = 1024 - marginX * 2;
  const pitchW = usableW / strips;

  for (let i = 0; i < strips; i++) {
    const x = marginX + i * pitchW;
    const isCenterStrip = i === 5;
    const isRedSoil = i % 2 === 0;

    if (isCenterStrip) {
      ctx.fillStyle = '#ccb58a';
    } else if (isRedSoil) {
      ctx.fillStyle = '#8f6c4f';
    } else {
      ctx.fillStyle = '#73654a';
    }
    ctx.fillRect(x + 4, 82, pitchW - 8, 860);

    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (let s = 96; s < 930; s += 14) {
      ctx.fillRect(x + 5, s, pitchW - 10, 2);
    }

    if (isCenterStrip) {
      ctx.fillStyle = 'rgba(138, 114, 78, 0.35)';
      ctx.fillRect(x + 16, 175, pitchW - 32, 42);
      ctx.fillRect(x + 16, 807, pitchW - 32, 42);

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;

      const topPoppingY = 188;
      const topBowlingY = 148;
      const botPoppingY = 836;
      const botBowlingY = 876;
      const leftRetX = x + 12;
      const rightRetX = x + pitchW - 12;

      [topBowlingY, topPoppingY, botPoppingY, botBowlingY].forEach((yPos) => {
        ctx.beginPath();
        ctx.moveTo(leftRetX - 12, yPos);
        ctx.lineTo(rightRetX + 12, yPos);
        ctx.stroke();
      });

      [leftRetX, rightRetX].forEach((xPos) => {
        ctx.beginPath();
        ctx.moveTo(xPos, topBowlingY - 14);
        ctx.lineTo(xPos, topPoppingY + 12);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(xPos, botPoppingY - 12);
        ctx.lineTo(xPos, botBowlingY + 14);
        ctx.stroke();
      });
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function buildPtfeMembraneTexture(): THREE.CanvasTexture | null {
  const canvas = createCanvas(512, 512);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#eff4f9';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(100,116,139,0.24)';
  ctx.lineWidth = 2;
  for (let y = 0; y <= 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(148,163,184,0.14)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(8, 3);
  return texture;
}

function buildPerimeterLedTexture(): THREE.CanvasTexture | null {
  const canvas = createCanvas(1024, 64);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#072b21');
  grad.addColorStop(0.25, '#10b981');
  grad.addColorStop(0.5, '#0f2957');
  grad.addColorStop(0.75, '#ea580c');
  grad.addColorStop(1, '#072b21');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 64);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px monospace';
  ctx.textBaseline = 'middle';
  const labels = ['STADIUMX • AHMEDABAD', 'MOTERA BOWL', 'SMART DIGITAL TWIN', 'ESTIMATED VISUALIZATION'];
  labels.forEach((label, idx) => {
    ctx.fillText(label, 28 + idx * 256, 33);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.repeat.set(6, 1);
  return texture;
}

function buildRubberWalkwayTexture(): THREE.CanvasTexture | null {
  const canvas = createCanvas(256, 256);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#181e29';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 8) {
    ctx.fillStyle = y % 16 === 0 ? '#242c3c' : '#11161f';
    ctx.fillRect(0, y, 256, 4);
  }
  ctx.strokeStyle = 'rgba(232,93,26,0.22)';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 252, 252);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(36, 2);
  return texture;
}

function buildPlazaPaverTexture(): THREE.CanvasTexture | null {
  const canvas = createCanvas(512, 512);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#363f4d';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(15,23,42,0.44)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  for (let i = 0; i < 2000; i++) {
    const x = (i * 113) % 510;
    const y = (i * 271) % 510;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y, 3, 3);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(24, 24);
  return texture;
}
