/** Until an image loads, it's laid out at a common photo shape. */
const UNKNOWN_SHAPE = 3 / 4;
/** Very tall or very wide images are cropped to keep the columns even. */
const clampShape = (shape: number) => Math.min(2, Math.max(0.4, shape));

export interface PackOptions {
  /** Width of the whole wall, in px. */
  width: number;
  /** The narrowest a column may get, in px. */
  minColumnWidth: number;
  gap: number;
  /** Fixed height each tile adds below its shaped part, e.g. a caption, in px. */
  footer: number;
}

export interface Packed {
  columnWidth: number;
  /** Height of the whole wall. */
  height: number;
  tiles: { left: number; top: number; height: number }[];
}

/**
 * Places tiles in columns, each going to the shortest column so far. `shapes` are heights as
 * a fraction of width (undefined while unknown), in the order the tiles are listed.
 */
export function pack(shapes: (number | undefined)[], options: PackOptions): Packed {
  const { width, minColumnWidth, gap, footer } = options;
  const columns = Math.max(2, Math.min(6, Math.floor((width + gap) / (minColumnWidth + gap))));
  const columnWidth = (width - gap * (columns - 1)) / columns;
  const heights = new Array<number>(columns).fill(0);
  const tiles = shapes.map((shape) => {
    const column = heights.indexOf(Math.min(...heights));
    const height = Math.round(columnWidth * clampShape(shape ?? UNKNOWN_SHAPE)) + footer;
    const top = heights[column] ?? 0;
    heights[column] = top + height + gap;
    return { left: column * (columnWidth + gap), top, height };
  });
  return { columnWidth, height: Math.max(0, Math.max(...heights) - gap), tiles };
}
