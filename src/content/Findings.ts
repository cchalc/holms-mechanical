import { boardOf, type ProspectBoard, unavailableTypes } from "#domain/Prospects"
import { decodeFindings, type Findings, overviewOf, type Overview, topicInputs } from "#domain/Findings"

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

// The ranked prospects on /findings/prospects. No scores are written yet (the scorer is #37), so every row
// reads "score pending" until they are.
export const prospectBoard: ProspectBoard = boardOf(findings, {
  unavailable: unavailableTypes(
    Object.entries(research)
      .filter(([path]) => path.endsWith("/switch-signals/catalogue.json"))
      .map(([, text]) => text)
  )
})

// Whether an id has a prospect record. A prospect flagged as a likely existing account is known, so its page
// answers with a note saying it is not ranked; an id with no record has no page.
export const isKnownProspect = (id: string): boolean =>
  findings.prospects.some((prospect) => prospect.prospect_id === id)
