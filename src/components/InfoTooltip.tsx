import { useId, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"

export function tooltipPosition(anchor: { left: number; top: number; bottom: number }, size: { width: number; height: number }, viewport: { width: number; height: number }) {
  const left = Math.max(8, Math.min(anchor.left, viewport.width - size.width - 8))
  const preferredTop = anchor.top >= size.height + 14 ? anchor.top - size.height - 6 : anchor.bottom + 6
  return { left, top: Math.max(8, Math.min(preferredTop, viewport.height - size.height - 8)) }
}

export function InfoTooltip({ label, text }: { label: string; text: string }) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const tooltip = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState({ left: 8, top: 8 })
  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      if (trigger.current && tooltip.current) setPosition(tooltipPosition(trigger.current.getBoundingClientRect(), tooltip.current.getBoundingClientRect(), { width: innerWidth, height: innerHeight }))
    }
    place()
    window.addEventListener("resize", place)
    window.addEventListener("scroll", place, true)
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true) }
  }, [open])
  return <>
    <button ref={trigger} type="button" className="info-tooltip-trigger" aria-label={label} aria-describedby={open ? id : undefined}
      onMouseEnter={() => setOpen(true)} onMouseLeave={() => { if (document.activeElement !== trigger.current) setOpen(false) }}
      onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={event => { if (event.key === "Escape") setOpen(false) }}>i</button>
    {open && createPortal(<div ref={tooltip} id={id} role="tooltip" className="info-tooltip-content" style={position}>{text}</div>, document.body)}
  </>
}
