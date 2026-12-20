// Computes research/switch-signals/ranking.json from the committed research JSON, at REFERENCE_DATE.
// Run it after the research or the score changes, then commit the file:
//
//   node scripts/rank-prospects.mts
//
// test/research/prospect-ranking.test.ts fails when the committed ranking differs from this output.

import * as fs from "node:fs"
import * as path from "node:path"
import { fileURLToPath } from "node:url"
import {
  type CatalogueEntry,
  type ProspectInput,
  type ProspectLink,
  rankProspects,
  REFERENCE_DATE,
  type SwitchSignal
} from "../src/domain/ProspectScore.ts"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const read = <A>(...parts: Array<string>): A =>
  JSON.parse(fs.readFileSync(path.join(root, ...parts), "utf8")) as A

const ranked = rankProspects({
  prospects: read<ReadonlyArray<ProspectInput>>("research", "fleet-universe", "prospects.json"),
  signals: read<ReadonlyArray<SwitchSignal>>("research", "switch-signals", "signals.json"),
  catalogue: read<ReadonlyArray<CatalogueEntry>>("research", "switch-signals", "catalogue.json"),
  links: read<ReadonlyArray<ProspectLink>>("research", "switch-signals", "links.json"),
  reference_date: REFERENCE_DATE
})

const out = path.join(root, "research", "switch-signals", "ranking.json")
fs.writeFileSync(out, `${JSON.stringify(ranked, null, 2)}\n`)
console.log(`wrote ${ranked.length} ranked prospects to ${path.relative(root, out)}`)
