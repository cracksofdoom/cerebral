import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export function Spinner({ className, label = "Loading" }: { className?: string; label?: string }) {
  return (
    <LoaderCircle
      role="status"
      aria-label={label}
      className={cn("size-5 animate-spin text-muted-foreground", className)}
    />
  );
}

export function FullScreenSpinner() {
  return (
    <div className="flex h-full min-h-40 items-center justify-center">
      <Spinner />
    </div>
  );
}
