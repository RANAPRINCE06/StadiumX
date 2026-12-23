import { useMemo } from 'react';

/**
 * Pure TypeScript ISO/IEC 18004 Byte-mode QR Code SVG encoder (Versions 1..10, ECC Level L).
 * Produces crisp vector modules with zero external runtime dependencies or network calls.
 */
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data: number[], eccCount: number): number[] {
  const gen = rsGeneratorPoly(eccCount);
  const res = new Array(eccCount).fill(0);
  for (const b of data) {
    const factor = b ^ res[0];
    res.shift();
    res.push(0);
    if (factor !== 0) {
      for (let j = 0; j < eccCount; j++) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return res;
}

interface QrVersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  blocks: number;
  eccPerBlock: number;
  alignments: number[];
}

// Level L specs supporting up to 271 UTF-8 bytes cleanly (Versions 1..10)
const QR_SPECS: QrVersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 19, blocks: 1, eccPerBlock: 7, alignments: [] },
  { version: 2, size: 25, dataCodewords: 34, blocks: 1, eccPerBlock: 10, alignments: [6, 18] },
  { version: 3, size: 29, dataCodewords: 55, blocks: 1, eccPerBlock: 15, alignments: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, blocks: 1, eccPerBlock: 20, alignments: [6, 26] },
  { version: 5, size: 37, dataCodewords: 108, blocks: 1, eccPerBlock: 26, alignments: [6, 30] },
  { version: 6, size: 41, dataCodewords: 136, blocks: 2, eccPerBlock: 18, alignments: [6, 34] },
  { version: 7, size: 45, dataCodewords: 156, blocks: 2, eccPerBlock: 20, alignments: [6, 22, 38] },
  { version: 8, size: 49, dataCodewords: 194, blocks: 2, eccPerBlock: 24, alignments: [6, 24, 42] },
  { version: 9, size: 53, dataCodewords: 232, blocks: 2, eccPerBlock: 30, alignments: [6, 26, 46] },
  { version: 10, size: 57, dataCodewords: 274, blocks: 2, eccPerBlock: 18, alignments: [6, 28, 50] },
];

export function encodeQrMatrix(text: string): boolean[][] {
  const bytes = Array.from(new TextEncoder().encode(text));
  const spec =
    QR_SPECS.find((s) => bytes.length + 3 <= s.dataCodewords) ?? QR_SPECS[QR_SPECS.length - 1];
  const payloadBytes = bytes.slice(0, Math.max(0, spec.dataCodewords - 3));

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  // Byte mode (0100) + length (8 bits for v1..v9, 16 bits for v10+)
  pushBits(0b0100, 4);
  pushBits(payloadBytes.length, spec.version >= 10 ? 16 : 8);
  for (const b of payloadBytes) {
    pushBits(b, 8);
  }

  const maxDataBits = spec.dataCodewords * 8;
  const term = Math.min(4, maxDataBits - bits.length);
  for (let i = 0; i < term; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < maxDataBits) {
    pushBits(padBytes[padIdx % 2], 8);
    padIdx++;
  }

  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b++) {
      byte = (byte << 1) | bits[i + b];
    }
    codewords.push(byte);
  }

  // Split blocks evenly (note all chosen v6..v10 Level L block counts divide equally)
  const blockSize = Math.floor(codewords.length / spec.blocks);
  const dataBlocks: number[][] = [];
  const eccBlocks: number[][] = [];
  let cursor = 0;
  for (let blk = 0; blk < spec.blocks; blk++) {
    const len = blk === spec.blocks - 1 ? codewords.length - cursor : blockSize;
    const chunk = codewords.slice(cursor, cursor + len);
    cursor += len;
    dataBlocks.push(chunk);
    eccBlocks.push(rsComputeEcc(chunk, spec.eccPerBlock));
  }

  const interleaved: number[] = [];
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) interleaved.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.eccPerBlock; i++) {
    for (const blk of eccBlocks) {
      if (i < blk.length) interleaved.push(blk[i]);
    }
  }

  const size = spec.size;
  const modules: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const isFunc: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setFn = (r: number, c: number, val: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      modules[r][c] = val;
      isFunc[r][c] = true;
    }
  };

  const drawFinder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const rr = r0 + dr;
        const cc = c0 + dc;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const isBorder = inOuter && (dr === 0 || dr === 6 || dc === 0 || dc === 6);
        const isCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFn(rr, cc, isBorder || isCore);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  for (const r of spec.alignments) {
    for (const c of spec.alignments) {
      const overlapsFinder =
        (r <= 8 && c <= 8) || (r <= 8 && c >= size - 9) || (r >= size - 9 && c <= 8);
      if (overlapsFinder) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const val = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
          setFn(r + dr, c + dc, val);
        }
      }
    }
  }

  // Format reserve + dark module
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      isFunc[8][i] = true;
      isFunc[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    isFunc[8][size - 1 - i] = true;
    isFunc[size - 1 - i][8] = true;
  }
  setFn(size - 8, 8, true);

  // Place data bits with mask pattern 0 ((r + c) % 2 === 0)
  const bitStream: number[] = [];
  for (const cw of interleaved) {
    for (let i = 7; i >= 0; i--) bitStream.push((cw >>> i) & 1);
  }

  let bitIdx = 0;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let rowOffset = 0; rowOffset < size; rowOffset++) {
      const row = upward ? size - 1 - rowOffset : rowOffset;
      for (const c of [col, col - 1]) {
        if (!isFunc[row][c]) {
          const bit = bitIdx < bitStream.length ? bitStream[bitIdx++] : 0;
          const masked = ((row + c) % 2 === 0 ? bit ^ 1 : bit) === 1;
          modules[row][c] = masked;
        }
      }
    }
    upward = !upward;
  }

  // Level L (01) + Mask 0 (000) -> 15-bit BCH + XOR mask 0x5412 -> 0x77c4 (bits MSB..LSB)
  const formatBits = 0b111011111000100;
  for (let i = 0; i < 15; i++) {
    const bit = ((formatBits >>> i) & 1) === 1;
    if (i < 6) modules[i][8] = bit;
    else if (i < 8) modules[i + 1][8] = bit;
    else modules[size - 15 + i][8] = bit;

    if (i < 8) modules[8][size - 1 - i] = bit;
    else if (i < 9) modules[8][15 - i] = bit;
    else modules[8][14 - i] = bit;
  }

  return modules;
}

interface TicketQrMatrixProps {
  value: string;
  sizePx?: number;
  label?: string;
}

export function TicketQrMatrix({
  value,
  sizePx = 168,
  label = 'Cryptographic stadium entry QR code',
}: TicketQrMatrixProps) {
  const { grid, pathData } = useMemo(() => {
    const matrix = encodeQrMatrix(value);
    const n = matrix.length;
    let d = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c]) {
          d += `M${c} ${r}h1v1h-1z`;
        }
      }
    }
    return { grid: n, pathData: d };
  }, [value]);

  return (
    <svg
      role="img"
      aria-label={label}
      data-testid="ticket-qr-matrix"
      width={sizePx}
      height={sizePx}
      viewBox={`-2 -2 ${grid + 4} ${grid + 4}`}
      shapeRendering="crispEdges"
      className="bg-white rounded-xl"
    >
      <rect x={-2} y={-2} width={grid + 4} height={grid + 4} fill="#FFFFFF" />
      <path d={pathData} fill="#050608" />
    </svg>
  );
}
