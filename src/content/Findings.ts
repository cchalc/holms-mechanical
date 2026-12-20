import { boardOf, type ProspectBoard } from "#domain/Prospects"
import { decodeFindings, type Findings, overviewOf, type Overview, topicInputs } from "#domain/Findings"

// Every research file under research/<topic>/, as text (JSON and JSONL). Read at build time, like the
// Markdown in content/, so the server and the browser decode the same records. Topics the data contract
// does not name are left out by topicInputs. vite.config.ts decodes the same files when the build starts,
// so a broken record fails the build; this module decodes them again for the running site.
const research: Record<string, string> = import.meta.glob("/research/*/*.{json,jsonl}", {
  eager: true,
  query: "?raw",
  import: "default"
})

export const findings: Findings = decodeFindings(topicInputs(research))

// The numbers and answers on /findings, computed once.
export const findingsOverview: Overview = overviewOf(findings)

// The ranked prospects on /findings/prospects. No scores are written yet (the scorer is #37), so every row
// reads "score pending" until they are.
export const prospectBoard: ProspectBoard = boardOf(findings)

// Whether an id names a prospect the ranking lists. A prospect flagged as a likely existing account is not
// listed, so its id has no page either.
export const isRankedProspect = (id: string): boolean => prospectBoard.rows.some((row) => row.prospect.prospect_id === id)
