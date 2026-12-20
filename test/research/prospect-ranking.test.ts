import { describe, expect, it } from "vitest"
import * as fs from "node:fs"
import * as path from "node:path"
import { rankProspects, REFERENCE_DATE, TOP_OPENERS } from "#domain/ProspectScore"

// The committed ranking must be the function's output on the committed data. If the score, the
// weights or the research JSON change, rerun `node scripts/rank-prospects.mts` and commit the result.
//
// RED: until ranking.json is committed and the score exists, each check is marked as expected to fail
// (`expectation` is `it.fails`). Flip it to `it` once ranking.json is generated from the corrected data.
const expectation = it.fails

const root = path.resolve(import.meta.dirname, "../..")
const topic = path.join(root, "research", "switch-signals")
const readJson = <A>(file: string): A => JSON.parse(fs.readFileSync(file, "utf8")) as A

type Committed = ReadonlyArray<{ prospect_id: string; total: number; opener: string | null; why_now: string }>

const inputs = () => ({
  prospects: readJson<Parameters<typeof rankProspects>[0]["prospects"]>(
    path.join(root, "research", "fleet-universe", "prospects.json")
  ),
  signals: readJson<Parameters<typeof rankProspects>[0]["signals"]>(path.join(topic, "signals.json")),
  catalogue: readJson<Parameters<typeof rankProspects>[0]["catalogue"]>(path.join(topic, "catalogue.json")),
  links: readJson<Parameters<typeof rankProspects>[0]["links"]>(path.join(topic, "links.json"))
})

const committedRanking = (): Committed => readJson<Committed>(path.join(topic, "ranking.json"))

describe("research/switch-signals/ranking.json", () => {
  expectation("equals the function's output on the committed data", () => {
    const computed = rankProspects({ ...inputs(), reference_date: REFERENCE_DATE })
    expect(committedRanking()).toStrictEqual(computed)
  })

  expectation("ranks every prospect that is not a likely existing account, and no other", () => {
    const { prospects } = inputs()
    const expected = prospects.filter((p) => !p.likely_existing_account).map((p) => p.prospect_id)
    expect(committedRanking().map((row) => row.prospect_id).sort()).toStrictEqual([...expected].sort())
  })

  expectation("gives a draft opener to the top prospects only, and a why-now line to every row", () => {
    committedRanking().forEach((row, index) => {
      expect(row.why_now.length, `why-now for ${row.prospect_id}`).toBeGreaterThan(0)
      if (index < TOP_OPENERS) {
        expect(row.opener, `opener for ${row.prospect_id}`).toEqual(expect.any(String))
      } else {
        expect(row.opener, `no opener below the top ${TOP_OPENERS}`).toBeNull()
      }
    })
  })

  expectation("is sorted by total, highest first", () => {
    const rows = committedRanking()
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i - 1]!.total >= rows[i]!.total, `order at ${i}`).toBe(true)
    }
  })
})
