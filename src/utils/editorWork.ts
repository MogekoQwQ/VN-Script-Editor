// Opt-in counters for isolated fixtures. Production has no listener, timers or retained samples.
export type EditorWork = "structureParse" | "outlineBuild" | "orderIndex" | "rowEstimate" | "estimateLookup" | "rowMeasure" | "rangeFrame" | "rangeHit"
let listener: ((work: EditorWork) => void) | undefined
export function observeEditorWork(next: (work: EditorWork) => void) {
  listener = next
  return () => { if (listener === next) listener = undefined }
}
export function recordEditorWork(work: EditorWork) { listener?.(work) }
