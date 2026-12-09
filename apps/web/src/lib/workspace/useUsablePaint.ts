"use client";
import {useEffect} from "react";

/** Start optional package preparation after the selected content has had a
 * presentation opportunity. A passive React effect can itself precede paint. */
export function useUsablePaint(usable: boolean, after?: () => void) {
  useEffect(() => {
    if (!usable) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        window.dispatchEvent(new Event("nexus:workspace-usable"));
        after?.();
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [usable, after]);
}
