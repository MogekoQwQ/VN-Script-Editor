import { build } from "esbuild"
import { readdirSync } from "node:fs"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import path from "node:path"

const root = fileURLToPath(new URL("../", import.meta.url))
const files = readdirSync(path.join(root, "tests"))
  .filter((name) => /\.test\.tsx?$/.test(name)).sort()
const groups = { characters: ["characterExportId.test.tsx", "characterSync.test.ts", "speakerMarkers.test.ts", "menuInteraction.test.ts"] }

export function selectTests(selectors, available = files) {
  if (!selectors.length) return available
  const selected = new Set()
  for (const selector of selectors) {
    const normalized = selector.replace(/\\/g, "/").replace(/^\.\//, "").replace(/^tests\//, "").toLowerCase()
    const matches = groups[normalized]
      ? available.filter((file) => groups[normalized].includes(file))
      : available.filter((file) => file.toLowerCase().includes(normalized))
    if (!normalized || !matches.length) throw new Error(`没有匹配的测试：${selector}`)
    matches.forEach((file) => selected.add(file))
  }
  return available.filter((file) => selected.has(file))
}

export async function runTests(selectors) {
  const selected = selectTests(selectors)
  console.log(`执行 ${selected.length} 个逻辑测试：${selected.join(", ")}`)
  let failed = 0
  for (const file of selected) {
    try {
      const compiled = await build({
        absWorkingDir: root, entryPoints: [`tests/${file}`], bundle: true,
        platform: "node", format: "cjs", write: false, jsx: "automatic", logLevel: "silent"
      })
      const result = spawnSync(process.execPath, [], {
        cwd: root, input: compiled.outputFiles[0].text, encoding: "utf8", timeout: 30000
      })
      if (result.stdout.trim()) console.log(result.stdout.trim())
      if (result.error || result.status !== 0) {
        failed++
        console.error(`[失败] ${file}\n${result.stderr || result.error || `退出状态 ${result.status}`}`)
      } else console.log(`[通过] ${file}`)
    } catch (error) {
      failed++
      console.error(`[失败] ${file}\n${error instanceof Error ? error.message : error}`)
    }
  }
  console.log(`结果：${selected.length - failed} 通过，${failed} 失败，共 ${selected.length} 个。`)
  return failed ? 1 : 0
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = await runTests(process.argv.slice(2)) }
  catch (error) { console.error(error instanceof Error ? error.message : error); process.exitCode = 1 }
}
