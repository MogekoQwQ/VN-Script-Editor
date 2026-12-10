export type ScrollReason = "navigation" | "history" | "editing"
export function scrollAlignment(reason: ScrollReason, typewriter: boolean) {
  return reason === "navigation" || (reason === "editing" && typewriter) ? "center" : "auto"
}

// Only move enough to expose the target line box; never center on ordinary input.
export function revealDelta(top: number, bottom: number, viewportTop: number, viewportBottom: number) {
  if (bottom > viewportBottom) return bottom - viewportBottom
  if (top < viewportTop) return top - viewportTop
  return 0
}
