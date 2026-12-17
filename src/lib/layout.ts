/**
 * The content column of a full screen: Today, a notebook's overview, its flashcards. It uses
 * the window's width up to 96rem (1536 px), so on most displays the content meets the sidebar
 * with only a small gutter rather than wide empty margins.
 *
 * It is a size container, so grids inside respond to the space they actually get, which
 * changes when the sidebar opens or closes: use `@xl:`, `@4xl:` and so on, not `sm:`/`lg:`.
 * Anything that bleeds to the edges (a horizontal scroller) uses the same gutter:
 * `-mx-5 px-5 md:-mx-6 md:px-6`.
 */
export const SCREEN = "@container mx-auto w-full max-w-[96rem] px-5 md:px-6";
