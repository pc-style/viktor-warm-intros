/** Moves focus to the open conversation, or to the main area when there is none. */
export function focusContent() {
  const target =
    document.querySelector<HTMLElement>('#v [role="log"]') ??
    document.querySelector<HTMLElement>("#v main");
  target?.focus({ preventScroll: true });
}

// Most actions here replace or disable the button that triggered them. The
// browser then drops focus to <body> and keyboard users restart at the top.
export function keepFocus() {
  let last: Element | null = null;
  const track = (e: FocusEvent) => (last = e.target as Element);
  // Clicking empty space clears focus on purpose, so don't restore it.
  const release = () => (last = null);
  const observer = new MutationObserver(() => {
    if (
      !last ||
      document.activeElement !== document.body ||
      !document.hasFocus()
    )
      return;
    if (!last.isConnected) focusContent();
    else if (!last.matches(":disabled"))
      (last as HTMLElement).focus({ preventScroll: true });
  });
  document.addEventListener("focusin", track);
  document.addEventListener("pointerdown", release, true);
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["disabled"],
  });
  return () => {
    observer.disconnect();
    document.removeEventListener("focusin", track);
    document.removeEventListener("pointerdown", release, true);
  };
}
