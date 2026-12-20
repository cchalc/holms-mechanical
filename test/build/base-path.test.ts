// The build's base path is the one BASE_PATH names (vite.config.ts), so the site's links, assets and
// routes all sit under it. Unset, BASE_PATH is the root, which local dev, preview and the tests use.
import config from "../../vite.config.ts"
import { expect, it } from "vitest"

const name = (process.env.BASE_PATH ?? "/").replace(/^\/+|\/+$/g, "")
const expected = name === "" ? "/" : `/${name}/`

it("builds under the base path BASE_PATH names", () => {
  expect(config.base).toBe(expected)
})
