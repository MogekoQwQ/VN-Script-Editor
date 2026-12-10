import assert from "node:assert/strict"
import { createRepresentativeLongProject } from "./fixtures/longProject"
import { validateProjectLike } from "../src/utils/projectValidation"

const project = createRepresentativeLongProject()
assert.equal(project.lines.length, 10000)
assert.equal(new Set(project.lines.map(line => line.id)).size, 10000)
assert.ok(validateProjectLike(project))
for (const speaker of ["#1", "#2", "#3", "#4", "#", "#menu", "#option", "#endmenu", "Lane", "lane"]) {
  assert.ok(project.lines.some(line => line.speaker === speaker), speaker)
}
assert.ok(project.lines.some(line => line.content === ""))
assert.ok(project.lines.some(line => line.content.endsWith("\n")))
assert.ok(project.lines[5000].content.length > 20000)
assert.equal(project.lines[9997].speaker, "#menu")
assert.equal(project.lines[9999].speaker, "Lane")
assert.deepEqual(project, createRepresentativeLongProject())
console.log("Representative long-project fixture tests passed")
