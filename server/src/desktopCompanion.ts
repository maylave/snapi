import { execFile, spawn } from "node:child_process"
import { existsSync } from "node:fs"
import path from "node:path"

export function startDesktop() {
  const shell = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
  const query = "[Console]::OutputEncoding = [Text.Encoding]::UTF8; (Get-Process -Id " + process.ppid + ").Path"
  execFile(shell, ["-NoProfile", "-NonInteractive", "-Command", query], { windowsHide: true }, (error, output) => {
    if (error) return console.warn("Snapi desktop", error.message)
    const server = output.trim()
    if (!path.isAbsolute(server) || !/^snapi-server(?:-x86_64-pc-windows-msvc)?\.exe$/i.test(path.basename(server))) return
    const app = path.join(path.dirname(server), "snapi-app.exe")
    if (!existsSync(app)) return
    const child = spawn(app, ["--background"], { cwd: path.dirname(app), detached: true, stdio: "ignore" })
    child.on("error", err => console.warn("Snapi desktop", err.message))
    child.unref()
  })
}
