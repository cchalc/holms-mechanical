// The site's diagrams, authored with Archify (https://github.com/tt-a1i/archify, Apache-2.0). The reviewed source of
// each one is diagrams/<slug>.<type>.json, listed in diagrams/manifest.json. `build` turns a source into the two files
// the site serves: public/diagrams/<slug>.html (Archify's interactive viewer, offline and self-contained) and
// public/diagrams/<slug>.svg (the light-theme picture a page embeds). It records the hashes of all three in
// diagrams/diagrams.lock.json, so `check` can tell, offline and without Archify, that every served file is the build
// of the source beside it.
//
// Archify works in .archify/<slug>/ (gitignored): its delivery receipt names absolute paths, and anything under
// public/ is deployed, so only the HTML and SVG are copied out. The update check is always off, and pages carry no
// update notice.
//
//   node scripts/diagrams.mjs build [slug ...]   every manifest entry when no slug is given (needs Archify and Chrome)
//   node scripts/diagrams.mjs check              offline: the files, the lock and the leak rules agree
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const TYPES = ["architecture", "workflow", "sequence", "dataflow", "lifecycle", "erd", "class", "tree", "timeline", "waterfall"]
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const sha256 = (path) => createHash("sha256").update(readFileSync(path)).digest("hex")

// The manifest's entries, or the reason it cannot be read. An entry names its slug, Archify diagram type, title,
// one-line summary, and the content page (a slug in content/) it explains.
export const entriesIn = (root) => {
  const entries = JSON.parse(readFileSync(join(root, "diagrams", "manifest.json"), "utf8"))
  if (!Array.isArray(entries)) throw new Error("diagrams/manifest.json must be a list")
  return entries
}

const sourceOf = (entry) => join("diagrams", `${entry.slug}.${entry.type}.json`)
const servedOf = (entry) => ({ html: join("public", "diagrams", `${entry.slug}.html`), svg: join("public", "diagrams", `${entry.slug}.svg`) })

// A local absolute path in a served file would publish a machine's layout (and usually a user name): home folders,
// root's home, the temp folders Archify and Chrome work in (macOS /var/folders and its /private alias, /tmp), and any
// file:// URL.
const LOCAL_PATH = /(?:file:\/\/|\/Users\/|\/home\/|\/root\/|\/private\/var\/|\/var\/folders\/|\/tmp\/|[A-Za-z]:\\Users\\)[^\s"'<>]+/

// The lock, or {} when there is none yet. A malformed lock (a bad merge of this generated file) is reported by name.
const readLock = (lockPath) => {
  if (!existsSync(lockPath)) return {}
  try {
    return JSON.parse(readFileSync(lockPath, "utf8"))
  } catch (error) {
    throw new Error(`diagrams/diagrams.lock.json: ${error.message} (rebuild with just diagrams)`)
  }
}

const writeLock = (lockPath, lock) => {
  const sorted = Object.fromEntries(Object.keys(lock).sort().map((slug) => [slug, lock[slug]]))
  writeFileSync(lockPath, `${JSON.stringify(sorted, null, 2)}\n`)
}

// The problems with the diagrams under `root`, as messages. None means they pass.
export const problemsIn = (root) => {
  const problems = []
  let entries
  try {
    entries = entriesIn(root)
  } catch (error) {
    return [`diagrams/manifest.json: ${error.message}`]
  }
  const lockPath = join(root, "diagrams", "diagrams.lock.json")
  let lock
  try {
    lock = readLock(lockPath)
  } catch (error) {
    return [error.message]
  }
  const slugs = new Set()
  const expected = new Set(["diagrams/manifest.json", "diagrams/diagrams.lock.json"])
  for (const entry of entries) {
    const where = `diagrams/manifest.json (${entry.slug ?? "no slug"})`
    if (typeof entry.slug !== "string" || !SLUG.test(entry.slug)) problems.push(`${where}: slug must be lower-case words joined by hyphens`)
    if (!TYPES.includes(entry.type)) problems.push(`${where}: type must be one of ${TYPES.join(", ")}`)
    for (const field of ["title", "summary", "page"]) {
      if (typeof entry[field] !== "string" || entry[field].trim() === "") problems.push(`${where}: ${field} is required`)
    }
    if (slugs.has(entry.slug)) problems.push(`${where}: slug is listed twice`)
    slugs.add(entry.slug)
    if (typeof entry.page === "string" && !existsSync(join(root, "content", `${entry.page}.md`))) {
      problems.push(`${where}: page content/${entry.page}.md does not exist`)
    }
    const source = sourceOf(entry)
    const { html, svg } = servedOf(entry)
    for (const path of [source, html, svg]) {
      expected.add(path)
      if (!existsSync(join(root, path))) problems.push(`${path}: missing (run just diagram ${entry.slug})`)
    }
    if (![source, html, svg].every((path) => existsSync(join(root, path)))) continue
    const locked = lock[entry.slug]
    if (locked === undefined) {
      problems.push(`diagrams/diagrams.lock.json: no entry for ${entry.slug} (run just diagram ${entry.slug})`)
    } else {
      if (locked.source !== sha256(join(root, source))) problems.push(`${source}: changed since its last build (run just diagram ${entry.slug})`)
      if (locked.html !== sha256(join(root, html))) problems.push(`${html}: not the build recorded in the lock (run just diagram ${entry.slug})`)
      if (locked.svg !== sha256(join(root, svg))) problems.push(`${svg}: not the build recorded in the lock (run just diagram ${entry.slug})`)
    }
    for (const path of [html, svg]) {
      const found = LOCAL_PATH.exec(readFileSync(join(root, path), "utf8"))
      if (found !== null) problems.push(`${path}: names a local path (${found[0].slice(0, 40)})`)
    }
    const rootTag = /<svg\b[^>]*>/.exec(readFileSync(join(root, svg), "utf8"))?.[0] ?? ""
    if (!/\sxmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(rootTag)) problems.push(`${svg}: root lacks the SVG namespace, so <img> cannot show it`)
  }
  for (const slug of Object.keys(lock)) {
    if (!slugs.has(slug)) problems.push(`diagrams/diagrams.lock.json: ${slug} is not in the manifest`)
  }
  for (const dir of ["diagrams", join("public", "diagrams")]) {
    if (!existsSync(join(root, dir))) continue
    for (const name of readdirSync(join(root, dir))) {
      const path = join(dir, name)
      if (!expected.has(path)) problems.push(`${path}: not a file of any manifest entry`)
    }
  }
  return problems
}

// Archify's CLI, installed for this project by `just archify-install`.
const archify = (root) => join(root, ".claude", "skills", "archify", "bin")

const build = (root, slugs) => {
  const entries = entriesIn(root)
  const chosen = slugs.length === 0 ? entries : slugs.map((slug) => {
    const entry = entries.find((item) => item.slug === slug)
    if (entry === undefined) throw new Error(`${slug} is not in diagrams/manifest.json`)
    return entry
  })
  if (!existsSync(join(archify(root), "archify.mjs"))) throw new Error("Archify is not installed: run just archify-install")
  const env = { ...process.env, ARCHIFY_UPDATE_CHECK_DISABLED: "1", ARCHIFY_UPDATE_NOTICE_DISABLED: "1" }
  const lockPath = join(root, "diagrams", "diagrams.lock.json")
  const lock = readLock(lockPath)
  mkdirSync(join(root, "public", "diagrams"), { recursive: true })
  for (const entry of chosen) {
    const work = join(root, ".archify", entry.slug)
    rmSync(work, { recursive: true, force: true })
    mkdirSync(work, { recursive: true })
    const html = join(work, `${entry.slug}.html`)
    const svg = join(work, `${entry.slug}.svg`)
    const run = (script, args) => execFileSync(process.execPath, [join(archify(root), script), ...args], { cwd: root, env, stdio: ["ignore", "pipe", "inherit"] }).toString()
    let receipt
    try {
      receipt = JSON.parse(run("archify.mjs", ["finalize", entry.type, sourceOf(entry), html, "--quality", "showcase", "--no-update-notice", "--out-dir", join(work, "review"), "--json"]))
    } catch (error) {
      const out = error.stdout?.toString() ?? ""
      throw new Error(`${entry.slug}: finalize failed\n${out.slice(0, 4000)}`)
    }
    if (receipt.status !== "pass") throw new Error(`${entry.slug}: finalize did not pass: ${JSON.stringify(receipt.gates)}`)
    run("export-svg.mjs", [html, svg, "light"])
    const served = servedOf(entry)
    copyFileSync(html, join(root, served.html))
    copyFileSync(svg, join(root, served.svg))
    lock[entry.slug] = { source: sha256(join(root, sourceOf(entry))), html: sha256(join(root, served.html)), svg: sha256(join(root, served.svg)) }
    // Locked as soon as its files are served, so a later entry's failure leaves no served file the lock disowns.
    writeLock(lockPath, lock)
    console.log(`diagrams: built ${entry.slug}`)
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
  const [command, ...rest] = process.argv.slice(2)
  if (command === "build") {
    build(root, rest)
  } else if (command === "check") {
    const problems = problemsIn(root)
    for (const problem of problems) console.error(`check-diagrams: ${problem}`)
    if (problems.length > 0) process.exit(1)
    console.log("check-diagrams: ok")
  } else {
    console.error("usage: node scripts/diagrams.mjs build [slug ...] | check")
    process.exit(2)
  }
}
