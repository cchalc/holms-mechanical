# holms-mechanical

An [Effect UI](https://ui.effect.website/) site that renders this project's Markdown content and
research as HTML.

## Install

Needs [devenv](https://devenv.sh/) and [direnv](https://direnv.net/). They provide Node 22, pnpm,
Bun, just, jq and Python.

```sh
direnv allow
just setup
just browsers   # once per machine: the headless Chrome that Bombadil drives
```

## Usage

```sh
just            # list recipes
just dev        # dev server at http://localhost:5173
just check      # the gate: types, tests, tear model tests, leak scan, lockfile hosts
just test-ui    # Bombadil explores the built site in headless Chrome
```

Write pages as Markdown in `content/`.

## Contributing

Read [AGENTS.md](AGENTS.md) first; it applies to humans and agents. Work happens in short
Worktrunk streams (`just stream <type>/<slug>`), tracked as GitHub issues. A Fizzy board
mirrors the issues for collaborators.

## License

TBD.
