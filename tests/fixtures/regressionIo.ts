import { STORAGE_KEY } from "../../src/utils/projectStorage"

// Opt-in UI adapters for isolated regression; never download into a user's default folder.
export function installRegressionIo() {
  if (location.hostname !== "127.0.0.1" || location.port !== "5197" || !new URLSearchParams(location.search).has("regression")) return
  const controls = document.getElementById("baseline-controls")!
  const status = document.createElement("pre")
  status.id = "regression-io-status"
  const output = document.createElement("textarea")
  output.setAttribute("aria-label", "回归捕获内容")
  const stored = document.createElement("textarea")
  stored.setAttribute("aria-label", "回归本地原文")
  const clipboard = document.createElement("textarea")
  clipboard.setAttribute("aria-label", "回归隔离剪贴板")
  const downloads: { name: string; text: string }[] = []
  const blobs = new Map<string, Blob>()
  const createUrl = URL.createObjectURL.bind(URL)
  URL.createObjectURL = blob => { const url = createUrl(blob); if (blob instanceof Blob) blobs.set(url, blob); return url }
  const click = HTMLAnchorElement.prototype.click
  HTMLAnchorElement.prototype.click = function() {
    const blob = blobs.get(this.href)
    if (!this.download || !blob) { click.call(this); return }
    const name = this.download
    void blob.text().then(text => {
      downloads.push({ name, text })
      if (downloads.length > 5) downloads.shift()
      blobs.delete(this.href)
      output.value = text
      status.textContent = JSON.stringify({ captured: downloads.map(file => ({ name: file.name, length: file.text.length })) })
    })
  }
  // Replace methods on the real receiver; this fixture never accesses the system clipboard.
  if (navigator.clipboard) {
    navigator.clipboard.readText = async () => clipboard.value
    navigator.clipboard.writeText = async (text: string) => { clipboard.value = text }
  }
  const nativeGet = Storage.prototype.getItem
  function button(text: string, action: () => void) {
    const el = document.createElement("button")
    el.textContent = text
    el.onmousedown = event => event.preventDefault()
    el.onclick = action
    controls.append(el)
  }
  button("回归读取本地原文", () => { stored.value = nativeGet.call(localStorage, STORAGE_KEY) ?? "<missing>" })
  button("回归导入捕获项目", () => {
    const file = [...downloads].reverse().find(item => item.name.endsWith(".vns"))
    if (!file) { status.textContent = "没有捕获的项目文件"; return }
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
    const data = new DataTransfer()
    data.items.add(new File([file.text], "regression-roundtrip.vns", { type: "application/json" }))
    input.files = data.files
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })
  controls.append(status, output, stored, clipboard)
}
