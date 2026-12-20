import { assert, describe, it } from "@effect/vitest"
import { initiatives, projectData, snapshot } from "#content/Project"
import { pages } from "#content/Content"

// The committed data is checked on every run. The loader already decodes it at import (and fails
// loudly there); these tests say what the committed files must look like.
describe("project data", () => {
  it("decodes the committed snapshot and joins it with the page listing", () => {
    assert.strictEqual(snapshot.version, 1)
    assert.isAbove(snapshot.graph.nodes.length, 0)
    assert.strictEqual(projectData.pages.length, pages.length)
    assert.isAbove(projectData.timeline.length, 0)
    assert.strictEqual(projectData.workstreams.length, 5)
  })

  it("keeps the committed snapshot to the whitelisted fields", () => {
    const text = JSON.stringify(snapshot)
    for (const field of ["author", "prompt", "files", "session", "file_hashes"]) {
      assert.notInclude(text, `"${field}"`)
    }
    assert.notMatch(text, /\/Users\/|\/home\//)
  })

  it("has between 12 and 18 initiatives, each with a unique id and a source page that exists", () => {
    assert.isAtLeast(initiatives.length, 12)
    assert.isAtMost(initiatives.length, 18)
    const ids = initiatives.map((item) => item.id)
    assert.strictEqual(new Set(ids).size, ids.length)
    const slugs = new Set(pages.map((page) => page.slug))
    for (const item of initiatives) {
      assert.isTrue(slugs.has(item.source), `${item.id} cites ${item.source}, which is not a page`)
    }
  })

  it("writes every initiative in plain brand voice, without dashes", () => {
    for (const item of initiatives) {
      assert.notMatch(`${item.title} ${item.pitch}`, /[–—]/, item.id)
    }
  })
})
