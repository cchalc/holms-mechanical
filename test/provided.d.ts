// The values the test run provides (vite.config.ts, `test.provide`), typed for `inject`.
import "vitest"

declare module "vitest" {
  export interface ProvidedContext {
    // The site's base path: "" at the root, or "/name" for a project site under BASE_PATH.
    basePath: string
  }
}
