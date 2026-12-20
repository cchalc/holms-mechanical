import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import type { TopicInput } from "#domain/Findings"

// The prospects fixture ledger: four ranked prospects and one likely existing account, two competitors, three
// switch signal types and four signals. It lives under test/fixtures/prospects, never in research/, and it is
// separate from the one-of-each fixture in test/fixtures/findings, whose counts the findings tests pin.
export const prospectsFixtureDir = fileURLToPath(new URL("../fixtures/prospects", import.meta.url))

// A fresh copy of the fixture's files, so a test can change one file without touching the others.
export const prospectsTopic = (): TopicInput => ({
  topic: "fixture-prospects",
  files: Object.fromEntries(readdirSync(prospectsFixtureDir).map((name) => [name, readFileSync(join(prospectsFixtureDir, name), "utf8")]))
})
