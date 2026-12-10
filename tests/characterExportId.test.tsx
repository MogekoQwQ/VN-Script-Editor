import assert from "node:assert/strict"
import { renderToStaticMarkup } from "react-dom/server"
import { createDefaultCharacterProfile, resolveCharacterExportId, buildCharacterSuggestions } from "../src/utils/characters"
import { migrateProject } from "../src/utils/projectMigration"
import { renameProjectCharacter } from "../src/utils/characterSync"
import { exportRenpy } from "../src/utils/exportRenpy"
import { CharacterMapEditor } from "../src/components/CharacterMapEditor"

for (const name of ["兰恩", "A", '引号"与\\斜杠', "内\n换行"]) {
  const profile = createDefaultCharacterProfile(name)
  assert.equal(profile.id, "")
  const expected = '"' + name.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n") + '"'
  for (const id of ["", " \t", undefined]) assert.equal(resolveCharacterExportId(id === undefined ? undefined : { id, color: "#000000" }, name), expected)
  assert.equal(resolveCharacterExportId({ id: "custom", color: "#000000" }, name), "custom")
  const project = migrateProject({ lines: [{ id: "a", speaker: name, content: "台词" }] })
  assert.equal(exportRenpy(project, { exportHeadings: true, includeBlankLinesAroundHeadings: false }), `${expected} "台词"`)
}
const legacy = migrateProject({ lines: [{ id: "a", speaker: "兰", content: "台词" }], characters: { 兰: '"兰"' } })
assert.equal(legacy.characters.兰.id, '"兰"', "do not infer a legacy default's provenance")
assert.equal(renameProjectCharacter(legacy, "兰", "新名").project.characters.新名.id, '"兰"')
const blank = migrateProject({ lines: legacy.lines })
const renamed = renameProjectCharacter(blank, "兰", "新名").project
assert.equal(renamed.characters.新名.id, "")
assert.equal(resolveCharacterExportId(renamed.characters.新名, "新名"), '"新名"')
assert.equal(buildCharacterSuggestions(["新名"], renamed.characters, "")[0].id, '"新名"')
const noop = () => {}
const markup = renderToStaticMarkup(<CharacterMapEditor characters={renamed.characters} activeSpeakers={["新名"]}
 statistics={new Map()} showStatistics={false} onShowStatisticsChange={noop} onRenameCharacter={() => null}
 onUpdateCharacter={noop} onReorderCharacters={noop} onBeginEdit={noop} onEndEdit={noop} />)
assert.match(markup, /placeholder="&quot;新名&quot;"/)
assert.match(markup, /aria-label="新名 导出 ID" value=""/)
console.log("Optional export IDs, escaped defaults, conservative migration and placeholders passed.")
