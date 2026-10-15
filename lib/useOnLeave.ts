"use client";
import { useEffect, useRef } from "react";

// Calls `fn` once when the user leaves: tab close/reload (pagehide) or a
// client-side navigation that unmounts the component.
export function useOnLeave(fn: () => void) {
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    let done = false;
    const fire = () => {
      if (done) return;
      done = true;
      fnRef.current();
    };
    window.addEventListener("pagehide", fire);
    return () => {
      window.removeEventListener("pagehide", fire);
      fire();
    };
  }, []);
}
