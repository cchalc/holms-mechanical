import { readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { Schema } from "effect"
import { decodeFindings, RunManifest } from "#domain/Findings"
import { replayInputOf, type ReplayInput } from "#domain/Replay"
import { fixtureTopic } from "./findings-fixture.ts"

// The method fixtures: a rich run (parallel fetches, a retry, a failure) on the fixture topic, and a run
// whose times are reconstructed, on another topic. They live under test/, never in research/.
const fixtureDir = fileURLToPath(new URL("../fixtures/method", import.meta.url))

const manifest = (name: string) =>
  Schema.decodeUnknownSync(RunManifest)(JSON.parse(readFileSync(join(fixtureDir, name), "utf8")))

export const richRun = () => manifest("run_manifest.json")
export const reconstructedRun = () => manifest("competitor_run.json")
export const mixedRun = () => manifest("mixed_run.json")

// The fixture ledger, with the two method runs in place of its own one-step run.
export const methodInput = (): ReplayInput => {
  const findings = decodeFindings([fixtureTopic()])
  return { ...replayInputOf(findings), manifests: [richRun(), reconstructedRun()] }
}

// The fixture ledger with one mixed run: its first step is reconstructed, its other two are measured.
export const mixedInput = (): ReplayInput => {
  const findings = decodeFindings([fixtureTopic()])
  return { ...replayInputOf(findings), manifests: [mixedRun()] }
}
