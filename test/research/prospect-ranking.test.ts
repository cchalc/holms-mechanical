import { describe, expect, it } from "vitest"
import * as fs from "node:fs"
import * as path from "node:path"
import { rankProspects, REFERENCE_DATE, TOP_OPENERS, WEIGHTS } from "#domain/ProspectScore"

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

// The Switch signals page and ADR 0002 state numbers taken from ranking.json. These derive them
// from the committed ranking and the fleet universe, so the prose cannot drift from the data.
// Strict expected failures mark findings the page does not yet meet; the fixing commit removes
// the `.fails`.

type Row = Committed[number] & { readonly reasons: ReadonlyArray<string> }
const rows = (): ReadonlyArray<Row> => readJson<ReadonlyArray<Row>>(path.join(topic, "ranking.json"))
const page = fs.readFileSync(path.join(root, "content", "switch-signals.md"), "utf8").replace(/\s+/g, " ")
const adr = fs.readFileSync(path.join(root, "docs", "adr", "0002-prospect-score.md"), "utf8").replace(/\s+/g, " ")
const universe = readJson<ReadonlyArray<{ readonly prospect_id: string; readonly vehicle_types: ReadonlyArray<string> }>>(
  path.join(root, "research", "fleet-universe", "prospects.json")
)

const datedRow = (row: Row): boolean => row.reasons.some((reason) => /window days: base /.test(reason))
const median = (xs: ReadonlyArray<number>): number => {
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2
}

const derived = () => {
  const ranked = rows()
  const types = new Map(universe.map((p) => [p.prospect_id, p.vehicle_types]))
  const position = (keep: (t: ReadonlyArray<string>) => boolean): ReadonlyArray<number> =>
    ranked.flatMap((row, i) => (keep(types.get(row.prospect_id) ?? []) ? [i + 1] : []))
  const tractor = (t: string) => /tractor/i.test(t)
  const trailer = (t: string) => /trailer/i.test(t)
  const onlyTractors = position((t) => t.length > 0 && t.every(tractor))
  const tractorsAndTrailers = position((t) => t.every((x) => tractor(x) || trailer(x)) && t.some(tractor) && t.some(trailer))
  const noTractors = position((t) => !t.some(tractor))
  const top = ranked.slice(0, TOP_OPENERS)
  const dated = ranked.filter(datedRow)
  const bonusOnly = ranked.filter((row) => !datedRow(row) && row.signal > 0)
  return {
    rows: ranked.length,
    dated: dated.length,
    maxSignal: Math.max(...ranked.map((row) => row.signal)),
    bonusOnly: bonusOnly.length,
    bonus: WEIGHTS.signal.nearbyListedBonus,
    topNoDated: top.filter((row) => !datedRow(row)).length,
    top: top.length,
    topTractor: top.filter((row) => (types.get(row.prospect_id) ?? []).some(tractor)).length,
    onlyTractors: { n: onlyTractors.length, median: median(onlyTractors) },
    tractorsAndTrailers: { n: tractorsAndTrailers.length, median: median(tractorsAndTrailers) },
    noTractors: { n: noTractors.length, median: median(noTractors) }
  }
}

const signalCountSentence = (d: ReturnType<typeof derived>): string =>
  `${d.dated} of the ${d.rows} have a dated in-window signal (the highest is ${d.maxSignal}, MCL McGill); ` +
  `another ${d.bonusOnly} score only the ${d.bonus}-point Newton bonus, which is distance, not a signal; ` +
  `the order is set mostly by fit and distance.`

const topSentence = (d: ReturnType<typeof derived>): string =>
  `${d.topNoDated} of the ${d.top} below have no dated switch signal. Their place comes from fit and distance. ` +
  `A rank says who to call first, not that a fleet plans to change provider.`

describe("the Switch signals page and ADR 0002 state the ranking's numbers", () => {
  it.fails("states the signal counts derived from ranking.json on the page and in the ADR", () => {
    const sentence = signalCountSentence(derived())
    expect(page).toContain(sentence)
    expect(adr).toContain(sentence)
  })

  it.fails("states how many of the top 15 have no dated switch signal, before the table", () => {
    expect(page).toContain(topSentence(derived()))
  })

  it.fails("titles the tractor point as a fit point, and states the derived medians on the page and in the ADR", () => {
    const d = derived()
    expect(page).toContain("**Tractor fleets score less on vehicle fit, but still fill the top of the list.**")
    expect(page).toContain(
      `Fleets with tractors only (${d.onlyTractors.n}) have a median rank of ${d.onlyTractors.median} of ${d.rows}, ` +
        `and fleets with tractors and trailers only (${d.tractorsAndTrailers.n}) a median of ${d.tractorsAndTrailers.median}. ` +
        `Fleets with no tractors (${d.noTractors.n}) have a median of ${d.noTractors.median}.`
    )
    expect(page).toContain(`${d.topTractor} of the top ${d.top} include tractors`)
    expect(adr).toContain(`median rank is ${d.tractorsAndTrailers.median} of ${d.rows}`)
    expect(adr).toContain(`(median rank ${d.tractorsAndTrailers.median} of ${d.rows})`)
    expect(adr).toContain(`${d.onlyTractors.n} run tractors only (median ${d.onlyTractors.median})`)
    expect(adr).toContain(`${d.noTractors.n} run no tractors (median ${d.noTractors.median}`)
  })

  it.fails("describes signal combination as a share of what is left, never past 40", () => {
    expect(page).toContain("Each further signal adds a share of what is left, so the signals never pass 40.")
  })

  it.fails("says the listed-for-sale competitor may be unconfirmed on the page", () => {
    expect(page).toContain("a competitor that may be listed for sale gets 2 points, for distance alone")
  })
})
