import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { pack } from "./pack";

interface MasonryProps<T> {
  items: T[];
  keyOf: (item: T) => string;
  /** Height as a fraction of width; undefined while unknown. */
  shapeOf: (item: T) => number | undefined;
  render: (item: T) => ReactNode;
  label: string;
  /** The narrowest a column may get, in px. */
  minColumnWidth?: number;
  /** Fixed height each tile adds below its shaped part, e.g. a caption, in px. */
  footer?: number;
  gap?: number;
  className?: string;
}

/**
 * Tiles of different heights packed into columns, each tile going to the shortest column so
 * far. Tiles stay in list order in the document, so keyboard and screen reader order runs
 * newest first, while the eye sees a packed wall.
 */
export function Masonry<T>({
  items,
  keyOf,
  shapeOf,
  render,
  label,
  minColumnWidth = 220,
  footer = 0,
  gap = 12,
  className,
}: MasonryProps<T>) {
  const ref = useRef<HTMLUListElement>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    setWidth(element.clientWidth);
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const packed = pack(items.map(shapeOf), { width, minColumnWidth, gap, footer });

  return (
    <ul
      ref={ref}
      aria-label={label}
      className={cn("relative", className)}
      style={{ height: width ? packed.height : undefined }}
    >
      {width > 0 &&
        items.map((item, i) => {
          const tile = packed.tiles[i];
          return (
            tile && (
              <li
                key={keyOf(item)}
                className="absolute"
                style={{ ...tile, width: packed.columnWidth }}
              >
                {render(item)}
              </li>
            )
          );
        })}
    </ul>
  );
}
