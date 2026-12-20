import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import type { TopicInput } from "#domain/Findings"

// The fixture ledger: one topic that holds one source, one evidence, one claim, one segment, one channel
// play, one competitor, one prospect and one run manifest. It lives under test/, never in research/.
export const fixtureDir = fileURLToPath(new URL("../fixtures/findings", import.meta.url))

// A fresh copy of the fixture's files, so a test can change one file without touching the others.
export const fixtureTopic = (): TopicInput => ({
  topic: "fixture",
  files: Object.fromEntries(readdirSync(fixtureDir).map((name) => [name, readFileSync(join(fixtureDir, name), "utf8")]))
})
