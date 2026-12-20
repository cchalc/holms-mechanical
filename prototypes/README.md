# Prototypes

A prototype is a throwaway, hand-made visual mock that lets the owner react to a layout before any real
build starts. Each one lives in its own folder and is a static file you open directly in a browser, with
no build step, no network and dummy data only. The site does not render prototypes: Vite builds only the
root `index.html` and the Markdown in `content/`, and nothing here is linked from a route, a test or the
Pages deploy. Once the decision a prototype informs is made, delete it rather than maintain it.

## Mocks

- `findings-mock/`: layout of the findings views (overview, Why Tilbury, fleet prospects, method).
- `project-room/`: the Project room client view (story, timeline, workstreams, decisions, choose). One
  file, no build, open `index.html` in a browser. Choices stay in the browser and the URL hash.
