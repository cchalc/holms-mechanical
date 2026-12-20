import { describe, expect, it } from "vitest"
import * as fs from "node:fs"
import * as path from "node:path"
import { rankProspects, REFERENCE_DATE } from "#domain/ProspectScore"

// The committed ranking must be the function's output on the committed data. If the score, the
// weights or the research JSON change, rerun `node scripts/rank-prospects.mts` and commit the result.
// This test is what stops ranking.json drifting from the score.

const root = path.resolve(import.meta.dirname, "../..")
const topic = path.join(root, "research", "switch-signals")
const readJson = <A>(file: string): A => JSON.parse(fs.readFileSync(file, "utf8")) as A

type Committed = ReadonlyArray<{
  prospect_id: string
  total: number
  fit: number
  signal: number
  proximity: number
  opener: string
  why_now: string
}>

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
  it("equals the function's output on the committed data", () => {
    const computed = rankProspects({ ...inputs(), reference_date: REFERENCE_DATE })
    expect(committedRanking()).toStrictEqual(computed)
  })

  it("ranks every prospect that is not a likely existing account, and no other", () => {
    const { prospects } = inputs()
    const expected = prospects.filter((p) => !p.likely_existing_account).map((p) => p.prospect_id)
    expect(committedRanking().map((row) => row.prospect_id).sort()).toStrictEqual([...expected].sort())
  })

  it("gives every row a why-now line and a draft opener", () => {
    for (const row of committedRanking()) {
      expect(row.why_now.length, `why-now for ${row.prospect_id}`).toBeGreaterThan(0)
      expect(row.opener.length, `opener for ${row.prospect_id}`).toBeGreaterThan(0)
    }
  })

  it("has whole parts that sum to the total, within 0 to 100", () => {
    for (const row of committedRanking()) {
      expect(row.fit + row.signal + row.proximity, `parts of ${row.prospect_id}`).toBe(row.total)
      expect(row.total >= 0 && row.total <= 100, `total of ${row.prospect_id}`).toBe(true)
    }
  })

  it("is sorted by total, highest first", () => {
    const rows = committedRanking()
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i - 1]!.total >= rows[i]!.total, `order at ${i}`).toBe(true)
    }
  })
})
