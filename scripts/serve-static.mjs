// Serves the static build in dist/ the way GitHub Pages serves a project site, for `just test-ui-static`.
// The site lives under BASE_PATH (the same setting the build reads, default "/"). A request for a path
// serves that file, else its `index.html`, else its `.html` file, since Pages drops the extension. Any
// other path answers `404.html` with status 404. There is no server-side rendering: dist/ is all there is.
import { createServer } from "node:http"
import { existsSync, readFileSync, statSync } from "node:fs"
import { dirname, extname, join, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const dist = join(root, "dist")
const port = Number(process.env.HM_PORT ?? 5173)
// "" at the root, otherwise "/name" with no trailing slash, so a request path can be cut at it.
const name = (process.env.BASE_PATH ?? "/").replace(/^\/+|\/+$/g, "")
const prefix = name === "" ? "" : `/${name}`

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

// The file a site path names, inside dist/, or undefined.
const fileFor = (path) => {
  const relative = path.endsWith("/") ? `${path}index.html` : path
  const candidates = [relative, `${relative}/index.html`, `${relative}.html`]
  for (const candidate of candidates) {
    const file = resolve(dist, `.${candidate}`)
    if (!file.startsWith(dist + sep)) return undefined
    if (existsSync(file) && statSync(file).isFile()) return file
  }
  return undefined
}

const send = (response, status, file) => {
  response.writeHead(status, { "content-type": types[extname(file)] ?? "application/octet-stream" })
  response.end(readFileSync(file))
}

const notFound = (response) => send(response, 404, join(dist, "404.html"))

const server = createServer((request, response) => {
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

server.listen(port, () => console.log(`serving ${dist} at http://localhost:${port}${prefix}/`))
