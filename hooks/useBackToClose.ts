"use client";

import { useEffect, useRef } from "react";

// Open overlays, newest last. While any is open there is exactly one extra history entry
// (marked __overlay); Back lands below it and closes the top overlay only.
const stack: { close: () => void }[] = [];
let pendingBack = false;
let listening = false;
let scheduled = false;

const onOverlayEntry = () => Boolean(window.history.state?.__overlay);

// Make history match the stack. Deferred so "close A + open B" in one click is a no-op,
// and never overlapping an in-flight history.back() (which is async).
function reconcile() {
  scheduled = false;
  if (pendingBack) return;
  const want = stack.length > 0;
  const have = onOverlayEntry();
  if (want && !have) {
    // Keep Next's router state so the app router doesn't reload the page
    window.history.pushState({ ...window.history.state, __overlay: true }, "");
  } else if (!want && have) {
    pendingBack = true;
    window.history.back();
  }
}

function scheduleReconcile() {
  if (scheduled) return;
  scheduled = true;
  setTimeout(reconcile, 0);
}

function onPop() {
  if (pendingBack) {
    pendingBack = false; // our own back() finished
  } else if (stack.length > 0 && !onOverlayEntry()) {
    stack.pop()?.close(); // user pressed Back
  }
  scheduleReconcile(); // re-add the entry if overlays remain; skip stale ones
}

/** Android back button / back gesture closes the overlay instead of leaving the page. */
export function useBackToClose(isOpen: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!isOpen) return;
    if (!listening) {
      window.addEventListener("popstate", onPop);
      listening = true;
    }
    const entry = { close: () => onCloseRef.current() };
    stack.push(entry);
    scheduleReconcile();
    return () => {
      const i = stack.indexOf(entry);
      if (i !== -1) stack.splice(i, 1); // closed by X / save / swipe, not by Back
      scheduleReconcile();
    };
  }, [isOpen]);
}
