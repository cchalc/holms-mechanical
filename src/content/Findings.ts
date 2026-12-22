import { boardOf, inputsOf, type ProspectBoard } from "#domain/Prospects"
import { decodeFindings, type Findings, overviewOf, type Overview, topicInputs } from "#domain/Findings"
import { whyTilburyOf, type WhyTilburyView } from "#domain/WhyTilbury"
import { replayInputOf, type ReplayInput } from "#domain/Replay"

// Every file under research/, as text, at any depth. Read at build time, like the Markdown in content/, so
// the server and the browser decode the same records. topicInputs refuses a file the data contract does not
// name and leaves out only topics unrelated to the contract. vite.config.ts decodes the same files when the
// build starts, so a broken record fails the build; this module decodes them again for the running site.
const research: Record<string, string> = import.meta.glob("/research/**/*", {
  eager: true,
  query: "?raw",
  import: "default"
})

export const findings: Findings = decodeFindings(topicInputs(research))

// The numbers and answers on /findings, computed once.
export const findingsOverview: Overview = overviewOf(findings)

// The Why Tilbury view on /findings/why-tilbury: the segments, their drivers and sources, and the channel-play matrix.
export const whyTilbury: WhyTilburyView = whyTilburyOf(findings)
// The ranked prospects on /findings/prospects, with the scores and briefs of the committed ranking (#37).
export const prospectBoard: ProspectBoard = boardOf(findings, inputsOf(findings.rankings))

// The runs and ledger counts the replay on /findings/method reads, computed once.
export const findingsReplay: ReplayInput = replayInputOf(findings)
