import assert from "node:assert/strict"
import { migrateProject } from "../src/utils/projectMigration"
import { getProjectValidationError, validateProjectLike } from "../src/utils/projectValidation"
import { lookupCharacter, ensureCharacterProfile, buildSpeakerSuggestions } from "../src/utils/characters"
import { createProjectSaveSnapshot } from "../src/utils/projectSaveSnapshot"
import { readLocalProject, createProjectStorage } from "../src/utils/projectStorage"
import { createRepresentativeLongProject } from "./fixtures/longProject"
import { exportRenpy } from "../src/utils/exportRenpy"
import { buildPrintableHtml } from "../src/utils/exportPdfHtml"

const line = { id: "a", speaker: " Lane \t", content: '  中文 İ😀 [变量]{标签} \\"\n\n' }
const minimal = { lines: [line] }
const legacy = { lines: [line, { ...line, id: "b", speaker: "lane" }], characters: { " Lane ": "old_custom", lane: { id: "", color: "#aAbBcC" }, unused: "preserve" }, settings: { characterOrder: [" Lane ", "lane", "Lane", " "] } }
const before = JSON.stringify(legacy)
const migrated = migrateProject(legacy)
assert.equal(JSON.stringify(legacy), before, "candidate normalization must not mutate input")
assert.equal(migrated.version, 1)
assert.equal(migrated.lines[0].speaker, "Lane")
assert.equal(migrated.lines[0].content, line.content, "content whitespace/escapes remain byte-for-byte")
assert.equal(migrated.characters.Lane.id, "old_custom")
assert.equal(migrated.characters.lane.id, "", "preserve optional empty ID for R2, do not guess its provenance")
assert.equal(migrated.characters.unused, undefined, "R1 cleans unused role profiles after migration")
for (const id of ["", " \t", '"Lane"', "custom"]) {
  assert.equal(migrateProject({ ...minimal, characters: { Lane: { id, color: "#000000" } } }).characters.Lane.id, id)
}
assert.deepEqual(migrated.settings.characterOrder, ["Lane", "lane"])
assert.equal(migrated.settings.editorFontSize, 16)
assert.deepEqual(migrateProject(migrated), migrated, "migration is idempotent")
assert.deepEqual(migrateProject(JSON.parse(JSON.stringify(migrated))), migrated, "JSON round-trip remains legal")
assert.equal(migrateProject({ lines: [] }).lines.length, 1)
assert.equal(migrateProject({ lines: [{ speaker: "#endmenu", content: "汇合备注\n" }] }).lines[0].content, "汇合备注\n")

// A constant ID generator must neither collide with later valid IDs nor spin forever.
const nativeNow = Date.now, nativeRandom = Math.random
try {
  Date.now = () => 123; Math.random = () => 0.5
  const base = "line_123_i"
  const rows = [{ ...line, id: "duplicate" }, { ...line, id: "duplicate" }, { ...line, id: null },
    { ...line, id: base }, { ...line, id: base + "_1" }, { ...line, id: " " }, { ...line, id: 42 }]
  const result = migrateProject({ lines: rows })
  assert.equal(new Set(result.lines.map(row => row.id)).size, rows.length)
  assert.equal(result.lines[0].id, "duplicate")
  assert.equal(result.lines[3].id, base)
  assert.equal(result.lines[4].id, base + "_1")
  assert.ok(result.lines.every(row => row.id.trim()))
} finally { Date.now = nativeNow; Math.random = nativeRandom }

const bad: unknown[] = [null, [], {}, { lines: [null] }, { lines: [{ ...line, content: 123 }] },
  { lines: [{ id: "a", content: "不可丢失" }] }, { lines: [{ ...line, speaker: null }] },
  { ...minimal, version: 2 }, { ...minimal, version: "1" }, { ...minimal, title: 123 },
  { ...minimal, extension: { text: "未来数据" } }, { lines: [{ ...line, translations: ["future"] }] },
  { ...minimal, characters: { Lane: null } }, { ...minimal, characters: { " Lane ": "a", Lane: "b" } },
  { ...minimal, characters: { " ": "x" } }, { ...minimal, characters: { Lane: { id: 123 } } },
  { ...minimal, characters: { Lane: { color: "red" } } }, { ...minimal, characters: { Lane: { asset: "future" } } },
  { ...minimal, settings: null }, { ...minimal, settings: { exportHeadings: "false" } },
  { ...minimal, settings: { readingWrapChars: Infinity } }, { ...minimal, settings: { editorFontSize: "16" } },
  { ...minimal, settings: { characterOrder: [null] } }, { ...minimal, settings: { extra: 1 } },
  { ...minimal, meta: { updatedAt: 123 } }, { ...minimal, meta: { future: "x" } }]
for (const value of bad) {
  assert.equal(validateProjectLike(value), false, JSON.stringify(value))
  assert.ok(getProjectValidationError(value))
  assert.throws(() => migrateProject(value))
  const raw = JSON.stringify(value)
  let writes = 0
  const storage = () => ({ getItem: () => raw, setItem: () => { writes++ }, removeItem: () => { throw Error("must not remove") } })
  const result = readLocalProject(value => migrateProject(value), storage)
  assert.equal(result.kind, "invalid")
  if (result.kind === "invalid") assert.equal(result.raw, raw)
  assert.equal(createProjectStorage(result, storage, { canWrite: () => true, onConflict() {} }).save(migrated), false)
  assert.equal(writes, 0)
}

// Prototype property names are ordinary roles, across missing-profile creation and save/export consumers.
const names = ["__proto__", "constructor", "toString", "hasOwnProperty", "Lane", "lane"]
let roles = migrateProject({ lines: names.map((speaker, i) => ({ id: String(i), speaker, content: "文字" })),
  characters: JSON.parse('{"__proto__":{"id":"explicit","color":"#123456"}}') })
for (const name of names) assert.ok(lookupCharacter(roles.characters, name))
assert.equal(roles.characters.__proto__.id, "explicit")
assert.ok(exportRenpy(roles, { exportHeadings: true, includeBlankLinesAroundHeadings: false }).includes('explicit "文字"'))
assert.ok(buildPrintableHtml(roles).includes("#123456"))
assert.equal(lookupCharacter({}, "constructor"), undefined)
assert.ok(Object.hasOwn(ensureCharacterProfile({}, "constructor"), "constructor"))
assert.equal(buildSpeakerSuggestions(roles.lines, roles.characters, "").length, names.length)
assert.deepEqual(migrateProject(JSON.parse(JSON.stringify(roles))), roles)
roles = { ...roles, characters: {} }
assert.ok(Object.hasOwn(createProjectSaveSnapshot(roles).characters, "__proto__"))
assert.equal(lookupCharacter({}, "toString"), undefined)
const restored = readLocalProject(value => migrateProject(value), () => ({ getItem: () => before }))
assert.equal(restored.kind, "valid")
if (restored.kind === "valid") {
  assert.equal(restored.raw, before, "S3 must compare the original storage bytes, not the normalized candidate")
  assert.deepEqual(restored.project, migrated)
}

const long = createRepresentativeLongProject()
long.lines[5000].id = long.lines[0].id
const normalized = migrateProject(long)
assert.equal(normalized.lines.length, 10000)
assert.equal(new Set(normalized.lines.map(row => row.id)).size, 10000)
assert.deepEqual(normalized.lines.map(row => [row.speaker, row.content]), long.lines.map(row => [row.speaker.trim(), row.content]))
assert.equal(validateProjectLike(normalized), true, "incomplete Menu is not an invalid project file")
assert.equal(migrateProject({ ...minimal, settings: { readingWrapChars: 100, editorFontSize: 1 } }).settings.readingWrapChars, 60)
console.log("D1 candidate validation, lossless migration, IDs, roles and recovery protection passed.")
