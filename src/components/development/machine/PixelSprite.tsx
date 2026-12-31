import type { JSX } from 'react';
import type { PixelMatrix } from './sprites';

interface PixelSpriteProps {
  matrix: PixelMatrix;
  colors: Record<string, string>;
  x: number;
  y: number;
  opacity?: number;
  /** Integer upscale factor (nearest-neighbour, keeps the pixel grid crisp). */
  scale?: number;
}

/**
 * Renders a pixel matrix as run-length merged rects on the cell grid.
 * One matrix cell == `scale` SVG user units (the stage scales the whole grid).
 */
export const PixelSprite = ({ matrix, colors, x, y, opacity = 1, scale = 1 }: PixelSpriteProps) => {
  const rects: JSX.Element[] = [];

  matrix.forEach((row, r) => {
    let c = 0;
    while (c < row.length) {
      const ch = row[c];
      const fill = colors[ch];
      if (!fill) {
        c += 1;
        continue;
      }
      let len = 1;
      while (c + len < row.length && row[c + len] === ch) len += 1;
      rects.push(
        <rect
          key={`${r}-${c}`}
          x={x + c * scale}
          y={y + r * scale}
          width={len * scale}
          height={scale}
          fill={fill}
        />
      );
      c += len;
    }
  });

  return <g opacity={opacity}>{rects}</g>;
};
