import { useCallback, useEffect, useRef, type RefObject } from "react"
import type { Virtualizer } from "@tanstack/react-virtual"
import { revealDelta, scrollAlignment } from "../utils/editorScroll"

type Options = {
  scroll: RefObject<HTMLDivElement>
  virtualizer: Virtualizer<HTMLDivElement, HTMLDivElement>
  indexes: Map<string, number>
  typewriter: boolean
  cancelLayoutRestore: () => void
}

// Scroll intent is transient editor state, never document/history data.
export function useWritingScroll(options: Options) {
  const latest = useRef(options)
  latest.current = options
  const paused = useRef(false)
  const selecting = useRef(false)
  const frame = useRef<number | null>(null)
  const cancelFrame = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current)
    frame.current = null
  }, [])
  const interrupt = useCallback(() => {
    cancelFrame()
    latest.current.cancelLayoutRestore()
    latest.current.virtualizer.cancelScroll()
  }, [cancelFrame])
  const pause = useCallback(() => { paused.current = true; interrupt() }, [interrupt])
  const selection = useCallback((active: boolean) => {
    selecting.current = active
    if (active) pause()
  }, [pause])
  const ensureEndCaret = useCallback(() => {
    cancelFrame()
    frame.current = requestAnimationFrame(() => {
      frame.current = null
      const { scroll, virtualizer } = latest.current
      const host = scroll.current
      const input = document.activeElement
      if (paused.current || selecting.current || !host || !(input instanceof HTMLTextAreaElement || input instanceof HTMLInputElement) || !host.contains(input)) return
      // Native Chromium tracks arbitrary caret positions. At the end we can also
      // reserve a small visible margin from actual field geometry, without a text mirror.
      if (input.selectionStart !== input.selectionEnd || input.selectionEnd !== input.value.length) return
      const rect = input.getBoundingClientRect(), viewport = host.getBoundingClientRect()
      const style = getComputedStyle(input)
      const bottom = rect.bottom - parseFloat(style.paddingBottom) - parseFloat(style.borderBottomWidth)
      const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.65
      const delta = revealDelta(bottom - lineHeight, bottom, viewport.top + host.clientTop + 8, viewport.top + host.clientTop + host.clientHeight - 8)
      if (Math.abs(delta) > 0.5) virtualizer.scrollToOffset(host.scrollTop + delta)
    })
  }, [cancelFrame])
  const activate = useCallback((lineId: string, input?: HTMLElement, clicked = false) => {
    if (selecting.current) return
    interrupt()
    paused.current = false
    const { indexes, typewriter, virtualizer, scroll } = latest.current
    const index = indexes.get(lineId)
    if (index === undefined) return
    const host = scroll.current
    const row = input?.closest<HTMLElement>("[data-virtual-line-id]") ?? Array.from(host?.querySelectorAll<HTMLElement>("[data-virtual-line-id]") ?? []).find(node => node.dataset.virtualLineId === lineId)
    const tall = host && row && row.getBoundingClientRect().height > host.clientHeight - 16
    // Centering a huge row would move away from the caret the user just clicked.
    if (!tall && (typewriter || !clicked)) virtualizer.scrollToIndex(index, { align: scrollAlignment("editing", typewriter) })
    else if (tall && !clicked) virtualizer.scrollToIndex(index, { align: "end" })
    if (!clicked) ensureEndCaret()
  }, [interrupt, ensureEndCaret])
  const navigate = useCallback((index: number, history: boolean) => {
    if (selecting.current) return
    pause()
    latest.current.virtualizer.scrollToIndex(index, { align: scrollAlignment(history ? "history" : "navigation", latest.current.typewriter) })
  }, [pause])
  const input = useCallback(() => {
    if (selecting.current) return
    interrupt()
    paused.current = false
    ensureEndCaret()
  }, [interrupt, ensureEndCaret])
  useEffect(() => interrupt, [interrupt])
  return { pause, selection, activate, navigate, input, interrupt }
}
