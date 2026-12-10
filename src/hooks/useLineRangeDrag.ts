import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react"
import { createRangeDrag } from "../utils/rangeDrag"
import { recordEditorWork } from "../utils/editorWork"

export function useLineRangeDrag(options: {
  scroll: RefObject<HTMLDivElement>
  begin: (id: string, extend: boolean) => void
  extend: (id: string) => void
  changed: (dragging: boolean) => void
}) {
  const latest = useRef(options)
  latest.current = options
  const [dragging, setDragging] = useState(false)
  const [controller] = useState(() => createRangeDrag({
    requestFrame: callback => requestAnimationFrame(time => { recordEditorWork("rangeFrame"); callback(time) }),
    cancelFrame: id => window.cancelAnimationFrame(id),
    bounds: () => {
      const host = latest.current.scroll.current
      if (!host || host.clientWidth <= 0 || host.clientHeight <= 0) return null
      const rect = host.getBoundingClientRect()
      return { left: rect.left + host.clientLeft, right: rect.left + host.clientLeft + host.clientWidth,
        top: rect.top + host.clientTop, bottom: rect.top + host.clientTop + host.clientHeight, windowWidth: innerWidth, windowHeight: innerHeight }
    },
    scrollBy: delta => {
      const host = latest.current.scroll.current
      if (!host) return false
      const before = host.scrollTop
      host.scrollTop += delta
      return host.scrollTop !== before
    },
    hit: point => {
      recordEditorWork("rangeHit")
      const host = latest.current.scroll.current
      const row = document.elementFromPoint(point.x, point.y)?.closest<HTMLElement>("[data-virtual-line-id]")
      if (row && host?.contains(row)) return row.dataset.virtualLineId
      // During virtual mounting or over a margin, use only mounted viewport rows.
      const visible = Array.from(host?.querySelectorAll<HTMLElement>("[data-virtual-line-id]") ?? [])
        .filter(node => { const rect = node.getBoundingClientRect(); return rect.bottom > point.y && rect.top <= point.y })
      return visible[0]?.dataset.virtualLineId
    },
    extend: id => latest.current.extend(id),
    changed: active => { setDragging(active); latest.current.changed(active) }
  }))
  useEffect(() => {
    const move = (event: globalThis.PointerEvent) => {
      if (!controller.active) return
      event.preventDefault()
      controller.move({ x: event.clientX, y: event.clientY }, event.pointerId, event.buttons)
    }
    const end = (event: globalThis.PointerEvent) => controller.finish({ x: event.clientX, y: event.clientY }, event.pointerId)
    const cancel = (event: globalThis.PointerEvent) => controller.stop(event.pointerId)
    const stop = () => controller.stop()
    const hide = () => { if (document.hidden) stop() }
    const leave = (event: globalThis.PointerEvent) => {
      // Browser chrome can receive the pointer before coordinates reach a viewport edge.
      // Ignore pointerout from a virtual row already removed from the document.
      if (!event.relatedTarget && (!(event.target instanceof Node) || event.target.isConnected)) stop()
    }
    const key = (event: KeyboardEvent) => {
      if (!controller.active || ["Shift", "Control", "Meta", "Alt"].includes(event.key)) return
      if (event.key === "Escape") event.preventDefault()
      stop()
    }
    window.addEventListener("pointermove", move, { passive: false })
    window.addEventListener("pointerup", end)
    window.addEventListener("pointercancel", cancel)
    window.addEventListener("pointerout", leave)
    window.addEventListener("blur", stop)
    window.addEventListener("pagehide", stop)
    window.addEventListener("resize", stop)
    document.addEventListener("freeze", stop)
    window.addEventListener("keydown", key)
    document.addEventListener("visibilitychange", hide)
    return () => {
      controller.stop()
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", end)
      window.removeEventListener("pointercancel", cancel)
      window.removeEventListener("pointerout", leave)
      window.removeEventListener("blur", stop)
      window.removeEventListener("pagehide", stop)
      window.removeEventListener("resize", stop)
      document.removeEventListener("freeze", stop)
      window.removeEventListener("keydown", key)
      document.removeEventListener("visibilitychange", hide)
    }
  }, [controller])
  const start = (id: string, event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || event.isPrimary === false) return
    event.preventDefault()
    latest.current.begin(id, event.shiftKey)
    controller.start(id, { x: event.clientX, y: event.clientY }, event.pointerId)
  }
  return { dragging, start, stop: controller.stop }
}
