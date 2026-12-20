import { readdirSync, readFileSync } from "node:fs"
import { join, relative, sep } from "node:path"

// Every file under <root>/research, at any depth, as its path relative to <root> (research/<topic>/<file>)
// mapped to its text. Hidden files are left out. Nothing is filtered by name or extension: the decoder
// refuses a file the data contract does not name, so a misnamed ledger fails the build instead of vanishing.
export const readResearchFiles = (root) => {
  const files = {}
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue
      const path = join(dir, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.isFile()) files[relative(root, path).split(sep).join("/")] = readFileSync(path, "utf8")
    }
  }
  try {
    walk(join(root, "research"))
  } catch (error) {
    if (error.code !== "ENOENT") throw error
  }
  return files
}
