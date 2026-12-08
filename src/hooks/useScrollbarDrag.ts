import { useCallback, useLayoutEffect, useRef, useState, type MutableRefObject, type RefObject } from "react"
import { flushSync } from "react-dom"
import type { Virtualizer } from "@tanstack/react-virtual"
import { clampScrollTop, isVerticalScrollbarHit } from "../utils/scrollbarDrag"

type ViewportAnchor = { lineId: string | null; offset: number; top: number; atEnd: boolean }

function captureAnchor(scroll: HTMLDivElement): ViewportAnchor {
  const top = scroll.getBoundingClientRect().top + scroll.clientTop
  const rows = scroll.querySelectorAll<HTMLElement>("[data-virtual-line-id]")
  let first: HTMLElement | null = null
  for (const row of rows) {
    const rect = row.getBoundingClientRect()
    if (rect.bottom > top && (!first || rect.top < first.getBoundingClientRect().top)) first = row
  }
  return {
    lineId: first?.dataset.virtualLineId ?? null,
    offset: first ? first.getBoundingClientRect().top - top : 0,
    top: scroll.scrollTop,
    atEnd: scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop <= 1
  }
}

export function useScrollbarDrag(
  scrollRef: RefObject<HTMLDivElement>,
  virtualizer: Virtualizer<HTMLDivElement, HTMLDivElement>,
  lockedRef: MutableRefObject<boolean>
) {
  const [frozenHeight, setFrozenHeight] = useState<number | null>(null)
  const anchorRef = useRef<ViewportAnchor | null>(null)
  const previousAdjustment = useRef(virtualizer.shouldAdjustScrollPositionOnItemSizeChange)
  const finish = useCallback(() => {
    if (!lockedRef.current) return
    const scroll = scrollRef.current
    anchorRef.current = scroll ? captureAnchor(scroll) : null
    lockedRef.current = false
    virtualizer.shouldAdjustScrollPositionOnItemSizeChange = previousAdjustment.current
    setFrozenHeight(null)
  }, [scrollRef, virtualizer, lockedRef])

  useLayoutEffect(() => {
    const scroll = scrollRef.current
    const anchor = anchorRef.current
    if (frozenHeight !== null || !scroll || !anchor) return
    anchorRef.current = null
    let top = anchor.top
    if (anchor.atEnd) top = scroll.scrollHeight - scroll.clientHeight
    else if (anchor.lineId) {
      const row = [...scroll.querySelectorAll<HTMLElement>("[data-virtual-line-id]")]
        .find((node) => node.dataset.virtualLineId === anchor.lineId)
      if (row) top = scroll.scrollTop + row.getBoundingClientRect().top - scroll.getBoundingClientRect().top - scroll.clientTop - anchor.offset
    }
    scroll.scrollTop = clampScrollTop(top, scroll.scrollHeight, scroll.clientHeight)
  })

  useLayoutEffect(() => {
    const scroll = scrollRef.current
    if (!scroll) return
    const begin = (event: MouseEvent | PointerEvent) => {
      if (event.button !== 0 || lockedRef.current || event.target !== scroll) return
      if ("pointerType" in event && event.pointerType !== "mouse") return
      const rect = scroll.getBoundingClientRect()
      if (!isVerticalScrollbarHit({
        left: rect.left, top: rect.top, width: rect.width, height: rect.height,
        clientLeft: scroll.clientLeft, clientWidth: scroll.clientWidth,
        clientHeight: scroll.clientHeight, scrollHeight: scroll.scrollHeight
      }, event.clientX, event.clientY)) return
      virtualizer.cancelScroll()
      previousAdjustment.current = virtualizer.shouldAdjustScrollPositionOnItemSizeChange
      lockedRef.current = true
      virtualizer.shouldAdjustScrollPositionOnItemSizeChange = () => false
      // Commit the fixed extent before the browser starts its native thumb drag.
      flushSync(() => setFrozenHeight(virtualizer.getTotalSize()))
    }
    const recover = (event: MouseEvent) => { if (event.buttons === 0) finish() }
    const hide = () => { if (document.hidden) finish() }
    window.addEventListener("pointerdown", begin, true)
    window.addEventListener("mousedown", begin, true)
    window.addEventListener("pointerup", finish, true)
    window.addEventListener("mouseup", finish, true)
    window.addEventListener("pointercancel", finish, true)
    window.addEventListener("mousemove", recover, true)
    window.addEventListener("blur", finish)
    window.addEventListener("resize", finish)
    document.addEventListener("visibilitychange", hide)
    scroll.addEventListener("wheel", finish, { passive: true })
    scroll.addEventListener("touchstart", finish, { passive: true })
    window.addEventListener("keydown", finish, true)
    return () => {
      window.removeEventListener("pointerdown", begin, true)
      window.removeEventListener("mousedown", begin, true)
      window.removeEventListener("pointerup", finish, true)
      window.removeEventListener("mouseup", finish, true)
      window.removeEventListener("pointercancel", finish, true)
      window.removeEventListener("mousemove", recover, true)
      window.removeEventListener("blur", finish)
      window.removeEventListener("resize", finish)
      document.removeEventListener("visibilitychange", hide)
      scroll.removeEventListener("wheel", finish)
      scroll.removeEventListener("touchstart", finish)
      window.removeEventListener("keydown", finish, true)
      if (lockedRef.current) {
        lockedRef.current = false
        virtualizer.shouldAdjustScrollPositionOnItemSizeChange = previousAdjustment.current
      }
    }
  }, [scrollRef, virtualizer, lockedRef, finish])

  return { surfaceHeight: frozenHeight ?? virtualizer.getTotalSize(), isScrollbarDragging: frozenHeight !== null, finishScrollbarDrag: finish }
}
