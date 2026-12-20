// The decisions screen's rules, rendered inside its root (scoped under .project-decisions).
export const decisionsCss = `
.project-decisions .project-flow { display: flex; flex-wrap: wrap; align-items: stretch; gap: .6rem; list-style: none; margin: 0 0 .75rem; padding: 0; }
.project-decisions .project-flow li { flex: 1 1 8rem; border: var(--line); box-shadow: 4px 4px 0 var(--navy); background: var(--white); padding: .6rem .8rem; }
.project-decisions .project-flow li b { display: block; color: var(--navy); }
.project-decisions .project-flow li span { font-size: .85rem; color: #374151; }
.project-decisions .project-note { font-size: .9rem; color: #374151; }
.project-decisions .project-bars { list-style: none; margin: 0 0 .75rem; padding: 0; max-width: 42rem; }
.project-decisions .project-bars li { display: grid; grid-template-columns: 8rem 1fr 3rem; align-items: center; gap: .6rem; margin: .45rem 0; }
.project-decisions .project-bars .bar-track { display: block; height: .95rem; border: var(--line); background: var(--white); }
.project-decisions .project-bars .bar { display: block; height: 100%; background: var(--navy); border-radius: 0 4px 4px 0; }
.project-decisions .project-bars .bar-val { text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
.project-decisions table { border-collapse: collapse; margin-top: .5rem; font-size: .9rem; }
.project-decisions th, .project-decisions td { border: 1px solid var(--mid); padding: .3rem .6rem; text-align: left; }
.project-decisions .project-table-view summary { cursor: pointer; font-weight: 600; color: var(--navy); }
.project-decisions .project-accordion { display: grid; gap: 1rem; }
.project-decisions .project-chain { padding: 0; }
.project-decisions .project-chain-trigger { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .5rem .75rem; width: 100%; padding: .8rem 1rem; border: 0; background: var(--white); color: var(--navy); font: inherit; font-weight: 700; text-align: left; cursor: pointer; }
.project-decisions .project-chain-trigger[aria-expanded="true"] { background: var(--pale); }
.project-decisions .project-chain-panel { padding: .25rem 1rem 1rem; border-top: 2px solid var(--ink); }
.project-decisions .project-chain-panel h4 { font-size: .78rem; text-transform: uppercase; letter-spacing: .05em; color: #374151; margin: 1rem 0 .3rem; }
.project-decisions .project-chain-panel .project-list li { font-size: .92rem; }
.project-decisions .project-tag[data-verdict="chosen"] { background: var(--yellow); }
.project-decisions .project-tag[data-verdict="rejected"] { background: var(--grey); }
.project-decisions .project-tag[data-verdict="open"] { background: var(--pale); }
.project-decisions .project-tag[data-status] { font-size: .72rem; }
`
