import assert from "node:assert/strict"
import { createProjectSaveSnapshot } from "../src/utils/projectSaveSnapshot"
import { createLongProject } from "./fixtures/longProject"

const original = createLongProject(3)
const live = { ...original, lines: original.lines.map((line, i) => i === 1 ? { ...line, speaker: "  新角色 İ  ", content: "正文\n尾随\n" } : line) }
const before = JSON.stringify(live)
const snapshot = createProjectSaveSnapshot(live)
assert.equal(JSON.stringify(live), before, "snapshot must not mutate live text, role baseline or settings")
assert.equal(snapshot.lines, live.lines, "immutable lines can be shared during synchronous serialization")
assert.equal(snapshot.lines[1].speaker, "  新角色 İ  ", "save latest draft text; formal normalization remains D1/R1")
assert.ok(snapshot.characters["新角色 İ"])
assert.equal(live.characters["新角色 İ"], undefined)
assert.equal(snapshot.characters.作者.id, "writer", "keep existing custom profiles")
assert.equal(snapshot.characters.助手, undefined, "snapshot discards unused profiles without mutating live baseline")
assert.deepEqual(snapshot.settings.characterOrder, ["新角色 İ", "作者"])
assert.equal(live.settings.characterOrder, undefined)
assert.ok(snapshot.meta?.updatedAt)
assert.equal(snapshot.version, 1, "no pending-speaker format")
console.log("Latest project save/export snapshot isolation tests passed")
