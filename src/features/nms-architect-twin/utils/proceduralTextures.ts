import * as THREE from 'three';

/**
 * Generates crisp procedural Three.js CanvasTextures for Narendra Modi Stadium
 * without external image network dependencies. Safely returns null in non-DOM
 * environments (SSR/unit tests) so scenes degrade gracefully.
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
  pitchSquareTexture: THREE.CanvasTexture | null;
  ptfeMembraneTexture: THREE.CanvasTexture | null;
  perimeterLedTexture: THREE.CanvasTexture | null;
  plazaPaverTexture: THREE.CanvasTexture | null;
  dispose: () => void;
}

export function createNmsProceduralTextures(): NmsProceduralTextureSet {
  const outfieldGrassTexture = buildOutfieldGrassTexture();
  const pitchSquareTexture = buildPitchSquareTexture();
  const ptfeMembraneTexture = buildPtfeMembraneTexture();
  const perimeterLedTexture = buildPerimeterLedTexture();
  const plazaPaverTexture = buildPlazaPaverTexture();

  return {
    outfieldGrassTexture,
    pitchSquareTexture,
    ptfeMembraneTexture,
    perimeterLedTexture,
    plazaPaverTexture,
    dispose: () => {
      outfieldGrassTexture?.dispose();
      pitchSquareTexture?.dispose();
      ptfeMembraneTexture?.dispose();
      perimeterLedTexture?.dispose();
      plazaPaverTexture?.dispose();
    },
  };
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

  // Concentric mowed rings + crisp cross-cut mowed lanes
  const ringCount = 24;
  for (let i = ringCount; i >= 1; i--) {
    const r = (i / ringCount) * 510;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? '#1f7c3b' : '#196830';
    ctx.fill();
  }

  // Subtle North-South wicket mowing strips
  ctx.globalAlpha = 0.22;
  const stripeCount = 32;
  const stripeW = 1024 / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#4ade80' : '#0f4720';
    ctx.fillRect(i * stripeW, 0, stripeW, 1024);
  }
  ctx.globalAlpha = 1;

  // Fine grass grain micro-speckles
  for (let i = 0; i < 6500; i++) {
    const x = ((i * 73) % 1021) + 1;
    const y = ((i * 197) % 1019) + 1;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(134,239,172,0.06)' : 'rgba(5,46,22,0.09)';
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

  // Square base mown soil/grass apron
  ctx.fillStyle = '#5e7644';
  ctx.fillRect(0, 0, 1024, 1024);

  // Render 11 parallel cricket strips across the square (matching Motera's 11 center pitches)
  const strips = 11;
  const marginX = 56;
  const usableW = 1024 - marginX * 2;
  const pitchW = usableW / strips;

  for (let i = 0; i < strips; i++) {
    const x = marginX + i * pitchW;
    const isCenterStrip = i === 5;
    const isRedSoil = i % 2 === 0;

    if (isCenterStrip) {
      ctx.fillStyle = '#c8b288'; // Rolled match wicket clay
    } else if (isRedSoil) {
      ctx.fillStyle = '#8b6e52'; // Red-soil alternate strip
    } else {
      ctx.fillStyle = '#75684d'; // Black-soil alternate strip
    }
    ctx.fillRect(x + 4, 88, pitchW - 8, 848);

    // Subtle rolling texture lines
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (let s = 100; s < 920; s += 16) {
      ctx.fillRect(x + 5, s, pitchW - 10, 2);
    }

    // Center active pitch crisp white crease markings
    if (isCenterStrip) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;

      const topPoppingY = 188;
      const topBowlingY = 148;
      const botPoppingY = 836;
      const botBowlingY = 876;
      const leftRetX = x + 12;
      const rightRetX = x + pitchW - 12;

      // Top & bottom bowling & popping creases
      [topBowlingY, topPoppingY, botPoppingY, botBowlingY].forEach((yPos) => {
        ctx.beginPath();
        ctx.moveTo(leftRetX - 10, yPos);
        ctx.lineTo(rightRetX + 10, yPos);
        ctx.stroke();
      });

      // Return creases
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

  ctx.fillStyle = '#edf2f7';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle architectural PTFE panel seams & woven fiberglass grain
  ctx.strokeStyle = 'rgba(100,116,139,0.22)';
  ctx.lineWidth = 2;
  for (let y = 0; y <= 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(148,163,184,0.12)';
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

function buildPlazaPaverTexture(): THREE.CanvasTexture | null {
  const canvas = createCanvas(512, 512);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#333b48';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(15,23,42,0.42)';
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

  for (let i = 0; i < 1800; i++) {
    const x = (i * 113) % 510;
    const y = (i * 271) % 510;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y, 3, 3);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(22, 22);
  return texture;
}
