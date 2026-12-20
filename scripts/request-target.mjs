// The target a request is routed by. The Effect UI router answers a path whose percent escapes do not
// decode (`%zz`, or a lone `%E0`) with an empty 404 before the app sees it, so such a path never reaches
// the not-found page. Escaping each `%` in the path as `%25` makes the path decode: the escapes become
// literal text, which no slug can contain, so the not-found page answers with its own 404. A path that
// already decodes is returned unchanged, and so is the query string. scripts/serve.mjs applies this to
// every request, and test/oracles/routes.oracle.test.ts drives the same function.
export function safeTarget(target) {
  const cut = target.indexOf("?")
  const path = cut < 0 ? target : target.slice(0, cut)
  try {
    decodeURI(path)
    return target
  } catch {
    // The path is a prefix of the target, so the rest of the target is its query string.
    return path.replaceAll("%", "%25") + target.slice(path.length)
  }
}
