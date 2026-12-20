// Lint for oracle files and the production code they own (@tanstack/oracles). The rest of the
// repository has no lint yet; types are checked by `just typecheck`.
import oracles from "@tanstack/eslint-plugin-oracles"
import tsParser from "@typescript-eslint/parser"

export default [
  { ignores: ["node_modules/", "dist/", ".vite/", ".oracle-gaps-*/", "bombadil-output/"] },
  {
    files: ["test/oracles/**/*.ts", "src/**/*.ts", "scripts/**/*.mts"],
    languageOptions: { parser: tsParser, sourceType: "module" }
  },
  oracles.configs.recommended,
  oracles.configs.production,
  // scripts/request-target.mjs is production code an oracle owns, outside src/.
  { files: ["scripts/request-target.mjs"], plugins: { oracle: oracles }, rules: { "oracle/probe-form": "error" } }
]
