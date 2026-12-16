import { useEffect, useMemo, useRef } from "react";

export interface Debounced<A extends unknown[]> {
  (...args: A): void;
  /** Runs the pending call now, if there is one. */
  flush: () => void;
  cancel: () => void;
}

/**
 * A stable debounced wrapper around `callback`. A pending call is flushed on unmount,
 * so the last edit or reading position is never lost when leaving a screen.
 */
export function useDebouncedCallback<A extends unknown[]>(
  callback: (...args: A) => void,
  delay: number,
): Debounced<A> {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  const debounced = useMemo(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending: A | undefined;
    const run = () => {
      timer = undefined;
      if (!pending) return;
      const args = pending;
      pending = undefined;
      callbackRef.current(...args);
    };
    const fn = ((...args: A) => {
      pending = args;
      clearTimeout(timer);
      timer = setTimeout(run, delay);
    }) as Debounced<A>;
    fn.flush = () => {
      clearTimeout(timer);
      run();
    };
    fn.cancel = () => {
      clearTimeout(timer);
      pending = undefined;
    };
    return fn;
  }, [delay]);

  useEffect(() => () => debounced.flush(), [debounced]);
  return debounced;
}
