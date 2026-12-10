import assert from "node:assert/strict"
import { synchronizeProjectCharacters as sync, renameProjectCharacter } from "../src/utils/characterSync"
import { createProjectSaveSnapshot } from "../src/utils/projectSaveSnapshot"
import { migrateProject } from "../src/utils/projectMigration"
import { buildCharacterSuggestions, lookupCharacter } from "../src/utils/characters"
import { captureHistoryFrame, restoreHistoryFrame } from "../src/utils/history"
import { createRepresentativeLongProject } from "./fixtures/longProject"
import type { VNProject } from "../src/types"
import { parsePlainTextToLines, DEFAULT_PLAIN_TEXT_OPTIONS } from "../src/utils/importPlainText"

const source: VNProject = { version: 1, title: "R1", characters: {
  兰: { id: "lan", color: "#112233" }, 兰恩: { id: "lane", color: "#445566" }, stale: { id: "old", color: "#000000" }
}, lines: [{ id: "a", speaker: "兰", content: "  正文\n\n" }, { id: "b", speaker: "兰恩", content: "B" }],
settings: { exportHeadings: true, readingWrapChars: 32, editorFontSize: 16, indent: "", characterOrder: ["兰恩", "stale", "兰", "兰"] } }
const original = JSON.stringify(source)
const baseline = sync(source)
assert.deepEqual(Object.keys(baseline.characters), ["兰", "兰恩"])
assert.deepEqual(baseline.settings.characterOrder, ["兰恩", "兰"])
assert.equal(baseline.characters.兰, source.characters.兰)
assert.equal(baseline.lines, source.lines)
assert.equal(sync(baseline), baseline, "duplicate completion is a reference no-op")
assert.equal(JSON.stringify(source), original)

// Typing only changes live rows. Save/export independently normalizes the role set.
const live = { ...baseline, lines: baseline.lines.map((row, i) => i ? row : { ...row, speaker: "  新角色 İ  " }) }
const beforeSave = JSON.stringify(live)
const saved = createProjectSaveSnapshot(live)
assert.equal(JSON.stringify(live), beforeSave)
assert.equal(live.characters, baseline.characters)
assert.equal(live.characters["新角色 İ"], undefined)
assert.equal(saved.lines, live.lines)
assert.equal(saved.lines[0].speaker, "  新角色 İ  ")
assert.equal(saved.characters.兰, undefined)
assert.ok(saved.characters["新角色 İ"])
assert.equal(saved.characters.兰恩, baseline.characters.兰恩)
assert.deepEqual(Object.keys(migrateProject(saved).characters), ["新角色 İ", "兰恩"])
assert.equal(migrateProject(saved).lines[0].speaker, "新角色 İ")
const completed = sync(live)
assert.equal(completed.lines[0].content, source.lines[0].content)
assert.equal(completed.lines[1], baseline.lines[1])
assert.equal(completed.characters.兰, undefined)
assert.equal(completed.characters["新角色 İ"].id, "")
assert.deepEqual(buildCharacterSuggestions(Object.keys(live.characters), live.characters, "").map(row => row.displayName), ["兰", "兰恩"])

const renamed = renameProjectCharacter(baseline, "兰", " 兰恩·路克斯 ")
assert.equal(renamed.error, null)
assert.equal(renamed.project.characters["兰恩·路克斯"], baseline.characters.兰)
assert.deepEqual(renamed.project.settings.characterOrder, ["兰恩", "兰恩·路克斯"])
const conflict = renameProjectCharacter(baseline, "兰", "兰恩")
assert.equal(conflict.project, baseline)
assert.match(conflict.error!, /完整匹配与区分大小写/)
for (const name of ["", " ", "#", "#menu"]) assert.ok(renameProjectCharacter(baseline, "兰", name).error)

// Ordinary speaker changes/merge must not migrate source metadata to the target.
const merged = sync({ ...baseline, lines: baseline.lines.map(row => ({ ...row, speaker: "兰恩" })) })
assert.equal(merged.characters.兰恩, baseline.characters.兰恩)
assert.equal(merged.characters.兰, undefined)
const undoMerge = restoreHistoryFrame(merged, captureHistoryFrame(baseline))
assert.equal(undoMerge.characters.兰.id, "")
assert.equal(undoMerge.characters.兰.color, "#000000")
assert.equal(undoMerge.characters.兰恩, merged.characters.兰恩)
assert.deepEqual(undoMerge.settings.characterOrder, ["兰恩", "兰"])
const undoRename = restoreHistoryFrame(renamed.project, captureHistoryFrame(baseline))
assert.equal(undoRename.characters.兰.id, "")
assert.equal(restoreHistoryFrame(undoRename, captureHistoryFrame(renamed.project)).characters["兰恩·路克斯"].id, "")
const deleted = sync({ ...baseline, lines: baseline.lines.slice(1) })
assert.equal(deleted.characters.兰, undefined)
assert.equal(restoreHistoryFrame(deleted, captureHistoryFrame(baseline)).characters.兰.id, "")

const names = ["__proto__", "constructor", "Lane", "lane"]
const special = sync({ ...baseline, characters: {}, lines: names.map((speaker, i) => ({ id: String(i), speaker: ` ${speaker} `, content: "未变" })) },
  { idHints: JSON.parse('{"__proto__":"safe_id","constructor":"ctor"}') })
assert.equal(lookupCharacter(special.characters, "__proto__")?.id, "safe_id")
assert.equal(special.characters.constructor.id, "ctor")
assert.equal(Object.keys(special.characters).length, names.length)
assert.equal(renameProjectCharacter(special, "Lane", "lane").project, special)
assert.equal(renameProjectCharacter(special, "Lane", "LANE").error, null)
const parsed = parsePlainTextToLines('__proto__ "hello"\nconstructor "world"', { ...DEFAULT_PLAIN_TEXT_OPTIONS, speakerMatch: "renpy" })
const inserted = sync({ ...baseline, lines: [...baseline.lines, ...parsed.lines] }, { idHints: parsed.characterIdHints })
assert.equal(lookupCharacter(inserted.characters, "__proto__")?.id, "__proto__")
assert.equal(lookupCharacter(inserted.characters, "constructor")?.id, "constructor")
assert.equal(inserted.characters.兰, baseline.characters.兰)
assert.equal(sync({ ...baseline, lines: [] }).settings.characterOrder?.length, 0)
const long = sync(createRepresentativeLongProject())
assert.equal(sync(long), long)
assert.equal(long.lines.length, 10000)
console.log("R1 completed operations, role lifecycle, rename/merge, isolated snapshots and role-only history synchronization passed.")
