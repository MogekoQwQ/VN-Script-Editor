import assert from "node:assert/strict"
import { revealDelta, scrollAlignment } from "../src/utils/editorScroll"

assert.equal(scrollAlignment("navigation", false), "center")
assert.equal(scrollAlignment("navigation", true), "center")
assert.equal(scrollAlignment("history", true), "auto", "History never inherits typewriter centering")
assert.equal(scrollAlignment("editing", false), "auto")
assert.equal(scrollAlignment("editing", true), "center")
assert.equal(revealDelta(200, 226, 100, 500), 0)
assert.equal(revealDelta(490, 516, 100, 500), 16)
assert.equal(revealDelta(80, 106, 100, 500), -20)
assert.equal(revealDelta(100, 500, 100, 500), 0)
console.log("Reason-specific navigation/history/edit alignment and minimal caret reveal passed.")
