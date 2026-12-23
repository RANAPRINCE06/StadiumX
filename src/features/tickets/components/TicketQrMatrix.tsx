import { useMemo } from 'react';
import QRCode from 'qrcode';

/**
 * Standards-compliant ISO/IEC 18004 QR Code matrix generator & SVG renderer.
 * Uses `qrcode` (Error Correction Level M, automatic Version 1..40 without payload truncation,
 * penalty-evaluated mask selection, accurate version/format bits) with a mandatory 4-module quiet zone.
 */
export function encodeQrMatrix(text: string): boolean[][] {
  const payload = text.length > 0 ? text : 'STADIUMX';
  const qr = QRCode.create(payload, {
    errorCorrectionLevel: 'M',
  });
  const size = qr.modules.size;
  const data = qr.modules.data;
  const matrix: boolean[][] = Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (__, col) => Boolean(data[row * size + col])),
  );
  return matrix;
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

  const quietZone = 4;

  return (
    <svg
      role="img"
      aria-label={label}
      data-testid="ticket-qr-matrix"
      width={sizePx}
      height={sizePx}
      viewBox={`-${quietZone} -${quietZone} ${grid + quietZone * 2} ${grid + quietZone * 2}`}
      shapeRendering="crispEdges"
      className="bg-white rounded-xl"
    >
      <rect
        x={-quietZone}
        y={-quietZone}
        width={grid + quietZone * 2}
        height={grid + quietZone * 2}
        fill="#FFFFFF"
      />
      <path d={pathData} fill="#050608" />
    </svg>
  );
}
