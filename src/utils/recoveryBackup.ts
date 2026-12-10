// The browser can acknowledge starting a download, not the user saving it to disk.
export function downloadRecoveryBackup(raw: string, download = downloadRawText): boolean {
  try { download(raw); return true } catch { return false }
}

function downloadRawText(raw: string) {
  const url = URL.createObjectURL(new Blob([raw], { type: "text/plain;charset=utf-8" }))
  const anchor = document.createElement("a")
  try {
    anchor.href = url
    anchor.download = "vn-local-recovery-backup.txt"
    document.body.append(anchor)
    anchor.click()
  } finally {
    anchor.remove()
    // Leave the download time to consume the object URL.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
