import assert from "node:assert/strict"
import { clampScrollTop, isVerticalScrollbarHit } from "../src/utils/scrollbarDrag"

const box = { left: 200, top: 100, width: 730, height: 570, clientLeft: 0, clientWidth: 715, clientHeight: 570, scrollHeight: 670000 }
assert(isVerticalScrollbarHit(box, 920, 400))
assert(!isVerticalScrollbarHit(box, 914, 400), "Content must not start a scrollbar drag")
assert(!isVerticalScrollbarHit(box, 940, 400))
assert(!isVerticalScrollbarHit(box, 920, 80))
assert(!isVerticalScrollbarHit({ ...box, scrollHeight: 570 }, 920, 400))
assert(!isVerticalScrollbarHit({ ...box, clientWidth: 730 }, 920, 400), "No phantom scrollbar hit on overlay-free content")
assert(isVerticalScrollbarHit({ ...box, clientLeft: 15 }, 205, 400), "Left-side scrollbars are supported")
assert(!isVerticalScrollbarHit({ ...box, clientLeft: 15 }, 920, 400))
assert.equal(clampScrollTop(-20, 1000, 500), 0)
assert.equal(clampScrollTop(800, 1000, 500), 500)
assert.equal(clampScrollTop(300, 1000, 500), 300)
assert.equal(clampScrollTop(20, 100, 500), 0)
console.log("Scrollbar hit testing and viewport bounds passed.")
