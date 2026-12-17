import { createBrowserRouter } from "react-router";
import { NotFound, RouteError } from "@/components/RouteError";
import { FullScreenSpinner } from "@/components/Spinner";
import { HomePage } from "@/features/notebooks/HomePage";
import { NotebookLayout } from "@/features/notebooks/NotebookLayout";
import { NotebookOverview } from "@/features/notebooks/NotebookOverview";
import { AppShell } from "./AppShell";

/**
 * The reader (pdf.js, epub.js) and the page editor (BlockNote) are the heaviest parts of
 * the app, so they load on first use instead of at startup.
 */
export const router = createBrowserRouter([
  {
    path: "/",
    Component: AppShell,
    errorElement: <RouteError />,
    HydrateFallback: FullScreenSpinner,
    children: [
      { index: true, Component: HomePage },
      {
        path: "review",
        lazy: async () => ({
          Component: (await import("@/features/flashcards/ReviewPage")).ReviewPage,
        }),
      },
      {
        path: "notebooks/:notebookId",
        Component: NotebookLayout,
        children: [
          { index: true, Component: NotebookOverview },
          {
            path: "sources/:sourceId",
            lazy: async () => ({
              Component: (await import("@/features/reader/ReaderPage")).ReaderPage,
            }),
          },
          {
            path: "pages/:pageId",
            lazy: async () => ({
              Component: (await import("@/features/pages/PageEditorPage")).PageEditorPage,
            }),
          },
          {
            path: "images",
            lazy: async () => ({
              Component: (await import("@/features/gallery/GalleryPage")).GalleryPage,
            }),
          },
          {
            path: "cards",
            lazy: async () => ({
              Component: (await import("@/features/flashcards/CardsPage")).CardsPage,
            }),
          },
        ],
      },
      { path: "*", Component: NotFound },
    ],
  },
]);
