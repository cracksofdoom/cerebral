import { ChevronLeft, ChevronRight } from "lucide-react";
import { type ReactNode, useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ShelfProps<T> {
  title: string;
  /** Beside the title, e.g. a link to see everything. */
  action?: ReactNode;
  items: T[];
  keyOf: (item: T) => string;
  render: (item: T) => ReactNode;
  /**
   * How many items fit in view, as classes setting `--shelf-per` at container widths, e.g.
   * `"[--shelf-per:1] @xl:[--shelf-per:2]"`; they may set `--shelf-gap` too. On a touch
   * screen a quarter of the next item also shows, since there are no buttons to say that the
   * row scrolls.
   */
  sizing: string;
  className?: string;
}

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A row of items that scrolls sideways within the page's margins and snaps to whole items.
 * Items are sized so a whole number fit in view (on a phone, with part of the next one showing).
 * Previous and next buttons beside the title page through it when there's more than fits.
 */
export function Shelf<T>({
  title,
  action,
  items,
  keyOf,
  render,
  sizing,
  className,
}: ShelfProps<T>) {
  const headingId = useId();
  const scroller = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ atStart: true, atEnd: true });

  const measure = useCallback(() => {
    const element = scroller.current;
    if (!element) return;
    const atStart = element.scrollLeft <= 1;
    const atEnd = element.scrollLeft + element.clientWidth >= element.scrollWidth - 1;
    setEdges((previous) =>
      previous.atStart === atStart && previous.atEnd === atEnd ? previous : { atStart, atEnd },
    );
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the row's length changes with the items, not its box
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [measure, items.length]);

  const page = (direction: -1 | 1) => {
    const element = scroller.current;
    if (!element) return;
    // A viewful at a time; snapping then lines the first item up with the margin.
    element.scrollBy({
      left: direction * element.clientWidth,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  };

  const scrolls = !(edges.atStart && edges.atEnd);

  return (
    <section aria-labelledby={headingId} className={cn("space-y-3", className)}>
      <div className="flex min-h-7 items-center gap-2">
        <h2 id={headingId} className="mr-auto text-sm font-medium text-muted-foreground">
          {title}
        </h2>
        {action}
        {scrolls && (
          // Touch screens swipe instead.
          <div className="flex gap-1 [@media(hover:none)]:hidden">
            <Button
              variant="outline"
              size="icon-xs"
              className="size-7 rounded-full [&_svg]:size-4"
              aria-label={`Previous, ${title}`}
              disabled={edges.atStart}
              onClick={() => page(-1)}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="outline"
              size="icon-xs"
              className="size-7 rounded-full [&_svg]:size-4"
              aria-label={`Next, ${title}`}
              disabled={edges.atEnd}
              onClick={() => page(1)}
            >
              <ChevronRight />
            </Button>
          </div>
        )}
      </div>
      {/* The 4 px of padding, taken back by the margin, leaves room for focus rings. */}
      <ul
        ref={scroller}
        onScroll={measure}
        className={cn(
          "no-scrollbar -m-1 grid snap-x snap-mandatory scroll-px-1 grid-flow-col gap-(--shelf-gap) overflow-x-auto overscroll-x-contain p-1 [--shelf-gap:0.75rem] [--shelf-peek:0] [@media(hover:none)]:[--shelf-peek:0.25]",
          sizing,
        )}
        style={{
          gridAutoColumns:
            "calc((100% - (var(--shelf-per) + var(--shelf-peek) - 1) * var(--shelf-gap)) / (var(--shelf-per) + var(--shelf-peek)))",
        }}
      >
        {items.map((item) => (
          <li key={keyOf(item)} className="min-w-0 snap-start">
            {render(item)}
          </li>
        ))}
      </ul>
    </section>
  );
}
