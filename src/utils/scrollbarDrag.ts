export type ScrollbarGeometry = {
  left: number
  top: number
  width: number
  height: number
  clientLeft: number
  clientWidth: number
  clientHeight: number
  scrollHeight: number
}

export function isVerticalScrollbarHit(box: ScrollbarGeometry, x: number, y: number): boolean {
  if (box.scrollHeight <= box.clientHeight || x < box.left || x >= box.left + box.width ||
      y < box.top || y >= box.top + box.height) return false
  const contentLeft = box.left + box.clientLeft
  const contentRight = contentLeft + box.clientWidth
  return x < contentLeft || x >= contentRight
}

export function clampScrollTop(top: number, scrollHeight: number, clientHeight: number): number {
  return Math.max(0, Math.min(top, Math.max(0, scrollHeight - clientHeight)))
}
