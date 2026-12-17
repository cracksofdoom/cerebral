import { ChevronDown, ChevronUp } from "lucide-react";
import { type Ref, useState } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { pageLabel, parsePageInput } from "./pdf-navigation";

interface PageControlProps {
  page: number;
  total: number;
  labels: string[] | null;
  onGo: (page: number) => void;
  inputRef?: Ref<HTMLInputElement>;
  className?: string;
}

/**
 * Where you are in the PDF, and a quick way elsewhere: previous and next page, or type a page.
 * The field takes the printed page number when the PDF has one (xii, 45) or counts from the
 * first page.
 */
export function PageControl({ page, total, labels, onGo, inputRef, className }: PageControlProps) {
  const label = pageLabel(page, labels);
  // While editing, the typed text; otherwise the current page.
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const shownCount = labels && label !== String(page) ? `(${page} of ${total})` : `of ${total}`;

  const submit = () => {
    if (draft === null) return;
    const target = parsePageInput(draft, total, labels);
    if (target === null) {
      setInvalid(true);
      return;
    }
    setDraft(null);
    setInvalid(false);
    onGo(target);
  };

  return (
    <div
      className={cn(
        "flex h-9 items-center gap-0.5 rounded-full border border-border/70 bg-background/90 px-1 text-xs text-foreground shadow-sm backdrop-blur",
        className,
      )}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-xs"
            className="rounded-full"
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => onGo(page - 1)}
          >
            <ChevronUp />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Previous page</TooltipContent>
      </Tooltip>
      <form
        className="flex items-center gap-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <span className="pl-1 text-muted-foreground">Page</span>
        <input
          ref={inputRef}
          aria-label={`Page number, ${total} pages`}
          aria-invalid={invalid || undefined}
          inputMode={labels ? "text" : "numeric"}
          autoComplete="off"
          spellCheck={false}
          value={draft ?? label}
          onFocus={(event) => {
            setDraft(label);
            event.currentTarget.select();
          }}
          onChange={(event) => {
            setDraft(event.target.value);
            setInvalid(false);
          }}
          onBlur={() => {
            setDraft(null);
            setInvalid(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              event.currentTarget.blur();
            }
          }}
          className={cn(
            "h-6 rounded-md bg-muted/70 px-1 text-center font-medium tabular-nums outline-none focus:bg-muted focus:ring-2 focus:ring-ring/50",
            invalid && "ring-2 ring-destructive/60 focus:ring-destructive/60",
          )}
          style={{ width: `${Math.max(3, String(total).length, label.length) + 1.5}ch` }}
        />
        <span className="pr-1 text-muted-foreground tabular-nums">{shownCount}</span>
      </form>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-xs"
            className="rounded-full"
            aria-label="Next page"
            disabled={page >= total}
            onClick={() => onGo(page + 1)}
          >
            <ChevronDown />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Next page</TooltipContent>
      </Tooltip>
    </div>
  );
}
