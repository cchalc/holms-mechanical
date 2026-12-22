// The timeline's rules, rendered inside its root (scoped under .project-timeline, inside the room's .project).
export const timelineCss = `
.project-timeline .project-chips { display: flex; flex-wrap: wrap; gap: .4rem; margin: 0 0 .75rem; }
.project-timeline .project-chips .project-tag { padding: .35rem .75rem; font: inherit; font-size: .85rem; cursor: pointer; }
.project-timeline .project-count { font-size: .9rem; color: #374151; }
.project-timeline .timeline-day { margin-top: 1.5rem; }
.project-timeline .timeline-day h2 { font-size: 1.05rem; }
.project-timeline ol.timeline { list-style: none; margin: 0; padding: 0 0 0 1.25rem; border-left: 4px solid var(--navy); }
.project-timeline ol.timeline > li { margin: 0 0 .85rem; }
.project-timeline .timeline-row { display: flex; flex-wrap: wrap; gap: .35rem; align-items: center; font-size: .85rem; margin-bottom: .2rem; }
.project-timeline .timeline-row time { font-weight: 600; margin-right: .25rem; }
.project-timeline .project-detail { margin-top: .35rem; }
.project-timeline .project-detail-panel { margin-top: .4rem; font-size: .9rem; border-left: 3px solid var(--mid); padding-left: .6rem; }
`
