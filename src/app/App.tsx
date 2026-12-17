import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
// The DOM build of the provider, so navigations can ask for `flushSync`.
import { RouterProvider } from "react-router/dom";
import { Toaster, toast } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useIsMobile } from "@/hooks/use-media-query";
import { useResolvedTheme } from "@/hooks/use-theme";
import { errorMessage } from "@/lib/api";
import { reportError } from "@/lib/logger";
import { router } from "./router";

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: { silent?: boolean };
  }
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 5_000 },
  },
  // Failed reads render their own error states; log them so they can be diagnosed.
  queryCache: new QueryCache({
    onError: (error, query) => reportError(`query ${JSON.stringify(query.queryKey)}`, error),
  }),
  // One place to surface failed writes. Background writes opt out with `meta.silent`.
  mutationCache: new MutationCache({
    onError: (error, _variables, _result, mutation) => {
      reportError(`mutation ${JSON.stringify(mutation.options.mutationKey ?? "")}`, error);
      if (!mutation.meta?.silent) toast.error(errorMessage(error));
    },
  }),
});

export function App() {
  const isMobile = useIsMobile();
  const theme = useResolvedTheme();
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={400}>
        <RouterProvider router={router} />
        <Toaster
          theme={theme}
          position={isMobile ? "top-center" : "bottom-right"}
          closeButton
          richColors
        />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
