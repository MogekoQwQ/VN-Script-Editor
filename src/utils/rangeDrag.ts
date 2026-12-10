export type DragPoint = { x: number; y: number }
type Bounds = { left: number; right: number; top: number; bottom: number; windowWidth: number; windowHeight: number }

export function edgeScrollSpeed(y: number, top: number, bottom: number) {
  const band = Math.min(48, Math.max(1, (bottom - top) / 3))
  if (y < top + band) return -1200 * Math.min(1, (top + band - y) / band) ** 2
  if (y > bottom - band) return 1200 * Math.min(1, (y - bottom + band) / band) ** 2
  return 0
}

// A single frame owns both hit testing and edge scrolling; no document-sized work here.
export function createRangeDrag(options: {
  requestFrame: (callback: (time: number) => void) => number
  cancelFrame: (id: number) => void
  bounds: () => Bounds | null
  scrollBy: (delta: number) => boolean
  hit: (point: DragPoint) => string | undefined
  extend: (id: string) => void
  changed: (active: boolean) => void
}) {
  let active: { pointerId: number; point: DragPoint; lastId: string; time: number | null } | null = null
  let frame: number | null = null
  function stop(pointerId?: number) {
    if (!active || (pointerId !== undefined && pointerId !== active.pointerId)) return
    active = null
    if (frame !== null) options.cancelFrame(frame)
    frame = null
    options.changed(false)
  }
  function schedule() { if (active && frame === null) frame = options.requestFrame(tick) }
  function tick(time: number) {
    frame = null
    if (!active) return
    const bounds = options.bounds()
    if (!bounds) { stop(); return }
    const point = active.point
    if (point.x < 0 || point.y < 0 || point.x >= bounds.windowWidth || point.y >= bounds.windowHeight) { stop(); return }
    const dt = active.time === null ? 16 : Math.min(32, Math.max(0, time - active.time))
    active.time = time
    const insideX = point.x >= bounds.left && point.x < bounds.right
    const speed = insideX ? edgeScrollSpeed(point.y, bounds.top, bounds.bottom) : 0
    const moved = speed !== 0 && options.scrollBy(speed * dt / 1000)
    const id = insideX ? options.hit({ x: point.x, y: Math.max(bounds.top + 1, Math.min(bounds.bottom - 1, point.y)) }) : undefined
    if (id && active && id !== active.lastId) { active.lastId = id; options.extend(id) }
    if (moved) schedule()
  }
  return {
    get active() { return active !== null },
    start(id: string, point: DragPoint, pointerId: number) {
      stop()
      active = { pointerId, point, lastId: id, time: null }
      options.changed(true)
      schedule()
    },
    move(point: DragPoint, pointerId: number, buttons: number) {
      if (!active || pointerId !== active.pointerId) return
      if ((buttons & 1) === 0) { stop(); return }
      active.point = point
      schedule()
    },
    finish(point: DragPoint, pointerId: number) {
      if (!active || pointerId !== active.pointerId) return
      const bounds = options.bounds()
      if (bounds && point.x >= bounds.left && point.x < bounds.right && point.y >= 0 && point.y < bounds.windowHeight) {
        const id = options.hit({ x: point.x, y: Math.max(bounds.top + 1, Math.min(bounds.bottom - 1, point.y)) })
        if (id && active && id !== active.lastId) { active.lastId = id; options.extend(id) }
      }
      // Consume the release endpoint even if its pointermove is waiting for the next frame.
      stop(pointerId)
    },
    stop
  }
}
