// Serves the static build in dist/ the way GitHub Pages serves a project site, for `just test-ui-static`.
// The site lives under BASE_PATH (the same setting the build reads, default "/"). A request for a path
// serves that file, else its `index.html`, else its `.html` file, since Pages drops the extension. Any
// other path answers `404.html` with status 404. There is no server-side rendering: dist/ is all there is.
// It listens on 127.0.0.1 only.
import { createServer } from "node:http"
import { existsSync, readFileSync, statSync } from "node:fs"
import { dirname, extname, join, resolve, sep } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { sitePathOf } from "./base-path.mjs"

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8"
}

// A server for the built site in `dist` under `base` (a path such as "/holms-mechanical", or "" at the root).
export const createSiteServer = ({ dist, base }) => {
  // "" at the root, otherwise "/name" with no trailing slash, so a request path can be cut at it.
  const name = sitePathOf(base)
  const prefix = name === "" ? "" : `/${name}`
  const root = resolve(dist)

  // The file a site path names, inside dist, or undefined.
  const fileFor = (path) => {
    const relative = path.endsWith("/") ? `${path}index.html` : path
    const candidates = [relative, `${relative}/index.html`, `${relative}.html`]
    for (const candidate of candidates) {
      const file = resolve(root, `.${candidate}`)
      if (!file.startsWith(root + sep)) return undefined
      if (existsSync(file) && statSync(file).isFile()) return file
    }
    return undefined
  }

  const send = (response, status, file) => {
    response.writeHead(status, { "content-type": types[extname(file)] ?? "application/octet-stream" })
    response.end(readFileSync(file))
  }

  const notFound = (response) => send(response, 404, join(root, "404.html"))

  return createServer((request, response) => {
    let path
    try {
      path = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname)
    } catch {
      return notFound(response)
    }
    // The site's root without its slash is the site, as Pages redirects it.
    if (prefix !== "" && path === prefix) {
      response.writeHead(301, { location: `${prefix}/` })
      return response.end()
    }
    if (prefix !== "" && !path.startsWith(`${prefix}/`)) return notFound(response)
    const file = fileFor(path.slice(prefix.length) || "/")
    return file === undefined ? notFound(response) : send(response, 200, file)
  })
}

// Run as `node scripts/serve-static.mjs`: serve the repository's dist/ on HM_PORT (default 5173).
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
  const port = Number(process.env.HM_PORT ?? 5173)
  const base = process.env.BASE_PATH ?? "/"
  createSiteServer({ dist: join(root, "dist"), base }).listen(port, "127.0.0.1", () =>
    console.log(`serving ${join(root, "dist")} at http://127.0.0.1:${port}${sitePathOf(base) === "" ? "" : `/${sitePathOf(base)}`}/`)
  )
}
