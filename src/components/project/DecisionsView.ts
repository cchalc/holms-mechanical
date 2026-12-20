// The decisions screen: how the agents work, the record counts by type (CSS bars with a table behind them),
// and one accordion item per goal chain. Rejected options stay in: they show what was not done. The view
// draws no h1: the frame draws the page's one heading.
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html, HtmlHead } from "effect/ui/html"
import { Accordion, AccordionItem } from "effect/ui/kit"
import { snapshot, type ProjectData } from "#content/Project"
import { type DecisionChain, type GraphNode, type NodeType, type OptionChoice } from "#domain/Project"
import { commitUrl, nodeTypeLabel, statusLabel } from "#components/project/labels"
import { decisionsCss } from "#components/project/decisions.css"

const ChainList = Schema.declare((u: unknown): u is ReadonlyArray<DecisionChain> => Array.isArray(u))
const ChainMessage = UiSchema.TaggedEnum({ ToggledChains: { value: Schema.Array(Schema.String) } })

const verdictLabel: Readonly<Record<OptionChoice["verdict"], string>> = {
  chosen: "Chosen",
  rejected: "Rejected",
  open: "Open"
}

// The record types in the order the graph runs: the goal, its options, the decision, the actions, the
// outcomes, then the observations and revisits that attach anywhere.
const typeOrder: ReadonlyArray<NodeType> = ["goal", "option", "decision", "action", "outcome", "observation", "revisit"]

const flow: ReadonlyArray<readonly [step: string, meaning: string]> = [
  ["Goal", "What the owner asked for"],
  ["Options", "Approaches weighed"],
  ["Decision", "The option picked"],
  ["Actions", "Changes made"],
  ["Outcomes", "What happened"]
]

// A node in a list: its title, its status, and the commit that landed it when there is one.
const nodeItem = <Msg>(h: Html.H<Msg>, node: GraphNode) =>
  h.li.key(node.id).children(
    node.title,
    " ",
    h.span.class("project-tag").attr("data-status", node.status).children(statusLabel[node.status]),
    node.commit === undefined ? [] : [" ", h.a.attr("href", commitUrl(node.commit)).children(`commit ${node.commit}`)]
  )

const nodeList = <Msg>(h: Html.H<Msg>, nodes: ReadonlyArray<GraphNode>, empty: string) =>
  nodes.length === 0 ? h.p.children(empty) : h.ul.class("project-list").children(nodes.map((node) => nodeItem(h, node)))

// The body of one goal chain: its options with their verdicts and reasons, then what it led to.
const chainBody = <Msg>(h: Html.H<Msg>, chain: DecisionChain) => [
  h.h4.children("Options"),
  chain.options.length === 0
    ? h.p.children("No options were recorded for this goal.")
    : h.ul.class("project-list").children(
      chain.options.map((choice) =>
        h.li.key(`${choice.option.id}-${choice.decision?.id ?? choice.verdict}`).children(
          h.span.class("project-tag").attr("data-verdict", choice.verdict).children(verdictLabel[choice.verdict]),
          " ",
          choice.option.title,
          choice.rationale === undefined ? [] : [h.p.class("project-note").children(`Why: ${choice.rationale}`)],
          choice.decision === undefined ? [] : [h.p.class("project-note").children(`Led to: ${choice.decision.title}`)]
        )
      )
    ),
  h.h4.children("Decisions"),
  nodeList(h, chain.decisions, "No decision was recorded for this goal yet."),
  h.h4.children("Actions"),
  nodeList(h, chain.actions, "No actions yet."),
  h.h4.children("Outcomes"),
  nodeList(h, chain.outcomes, "No outcomes yet."),
  h.h4.children("Observations"),
  nodeList(h, chain.observations, "No observations.")
]

// One accordion item per goal chain. The first goal is open when the screen loads; the rest wait for a click.
const GoalChains = Html.component({
  name: "ProjectGoalChains",
  props: Schema.Struct({ chains: ChainList }),
  model: Schema.Struct({ open: Schema.Array(Schema.String) }),
  message: ChainMessage
}).make({
  init: ($) => ({ open: $.props.chains.slice(0, 1).map((chain) => chain.goal.id) }),
  update: { ToggledChains: ($, { value }) => $.evolve({ open: value }) },
  view: (h, model) =>
    Accordion(h, {
      props: { value: model.open, multiple: false },
      onEmit: { Toggled: ({ value }) => ChainMessage.ToggledChains({ value }) },
      view: (accordion) =>
        accordion.root(h.div.class("project-accordion")).children(
          h.props.chains.map((chain, index) =>
            AccordionItem(h, {
              key: chain.goal.id,
              props: { value: chain.goal.id, index },
              view: (item) =>
                item.root(h.div.class("project-card project-chain")).children(
                  item.header(h.h3).children(
                    item.trigger(h.button.class("project-chain-trigger")).children(
                      chain.goal.title,
                      " ",
                      h.span.class("project-tag").attr("data-status", chain.goal.status).children(statusLabel[chain.goal.status])
                    )
                  ),
                  item.panel(h.div.class("project-chain-panel"))?.children(chainBody(h, chain))
                )
            })
          )
        )
    })
})

const countsOf = () =>
  typeOrder.map((type) => ({
    type,
    label: nodeTypeLabel[type],
    count: snapshot.graph.nodes.filter((node) => node.type === type).length
  }))

// The whole screen is one component so its CSS travels with it (its head entry); the accordion is a child.
const DecisionsScreen = Html.component({
  name: "ProjectDecisions",
  props: Schema.Struct({ chains: ChainList }),
  model: Schema.Struct({}),
  message: Schema.Never
}).make({
  init: () => ({}),
  update: ($) => $.model,
  head: () => [HtmlHead.style(decisionsCss, { key: "project-decisions" })],
  view: (h) => {
    const counts = countsOf()
    const total = counts.reduce((sum, row) => sum + row.count, 0)
    const largest = Math.max(1, ...counts.map((row) => row.count))
    return h.div.class("project-decisions").children(
      h.p.class("project-lede").children(
        "Work runs as a graph. A goal leads to options. One option is chosen and the others are turned down. The decision then leads to actions, and the actions lead to outcomes."
      ),
      h.section.children(
        h.h2.children("How the agents work"),
        h.ol.class("project-flow").attr("aria-label", "The path through the decision graph").children(
          flow.map(([step, meaning]) => h.li.key(step).children(h.b.children(step), h.span.children(meaning)))
        ),
        h.p.class("project-note").children(
          "Observations can attach to any step. A decision is only recorded once an option is actually chosen. Records are made as the work happens, not written up afterwards."
        )
      ),
      h.section.children(
        h.h2.children("What the decision graph holds"),
        h.p.class("project-note").children(
          `Records by type, ${total} in total, from the decision graph, as of ${snapshot.generated_at.slice(0, 10)}. Read it as the shape of the work, not as a score.`
        ),
        h.ul.class("project-bars").attr("aria-label", "Count of decision-graph records by type").children(
          counts.map((row) =>
            h.li.key(row.type).attr("title", `${row.count} ${row.label.toLowerCase()} in the graph`).children(
              h.span.class("bar-name").children(row.label),
              h.span.class("bar-track").attr("aria-hidden", "true").children(
                h.span.class("bar").attr("style", `width: ${Math.round((row.count / largest) * 100)}%`)
              ),
              h.span.class("bar-val").children(String(row.count))
            )
          )
        ),
        h.details.class("project-table-view").children(
          h.summary.children("View as table"),
          h.table.children(
            h.caption.children("Records by type in the decision graph"),
            h.thead.children(h.tr.children(h.th.attr("scope", "col").children("Record type"), h.th.attr("scope", "col").children("Count"))),
            h.tbody.children([
              ...counts.map((row) => h.tr.key(row.type).children(h.td.children(row.label), h.td.children(String(row.count)))),
              h.tr.key("total").children(h.th.attr("scope", "row").children("Total"), h.td.children(String(total)))
            ])
          )
        )
      ),
      h.section.children(
        h.h2.children("Goal chains"),
        h.p.class("project-note").children("Rejected options are kept on purpose: they show what we chose not to do."),
        GoalChains(h, { key: "chains", props: { chains: h.props.chains } })
      )
    )
  }
})

export const DecisionsView = <Msg>(h: Html.H<Msg>, data: ProjectData) =>
  DecisionsScreen(h, { key: "decisions", props: { chains: data.chains } })
