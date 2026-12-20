// The workstreams' rules, rendered inside its root (scoped under .project-workstreams).
export const workstreamsCss = `
.project-workstreams .project-tablist { display: flex; flex-wrap: wrap; gap: .5rem; margin: 0 0 1.25rem; }
.project-workstreams .project-tablist .project-tag { padding: .45rem .85rem; font: inherit; font-size: .9rem; cursor: pointer; }
.project-workstreams .project-panel > h2 { margin-top: 0; }
.project-workstreams .project-progress { margin: 0 0 1.25rem; max-width: 40rem; }
.project-workstreams .project-progress .track { height: .8rem; border: var(--line); background: var(--white); margin-top: .35rem; }
.project-workstreams .project-progress .fill { height: 100%; background: var(--navy); }
.project-workstreams .project-progress .project-kpi-label { margin: 0; }
.project-workstreams .project-list li .project-tag { margin-right: .4rem; }
`
