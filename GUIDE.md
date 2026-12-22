# Guide: the research, the plans, and how we decided

This guide is for the people the work is *for*: Holm's Mechanical's owner and team, and anyone
reviewing the project on their behalf. You don't need to install anything or read code. Everything
below opens in your browser on GitHub.

If you're an engineer, the [README](README.md) is your starting point instead.

## What this project is

A working notebook about Holm's Mechanical, an independent auto repair and tire shop in Delta, BC.
It holds three kinds of work:

- **Research:** the shop's market, customers and competitors, built from public sources and cited.
- **Plans:** a 30-day marketing kickstart that uses free tools only, and a ranked list of what to
  automate first.
- **Decisions:** a record of every choice along the way, including the options we turned down and
  why.

Each page is a plain text file in the [`content/`](content/) folder, and GitHub shows it formatted.
The same pages are published as a website at
[cchalc.github.io/holms-mechanical](https://cchalc.github.io/holms-mechanical/).

## Start here

If you read only five pages, read these, in this order:

1. **[Research summary](content/research-summary.md):** what we found, and the opportunities
   ranked. It links to everything else.
2. **[Business baseline](content/holms-baseline.md):** the shop as it presents itself today, as a
   reference point.
3. **[Automation roadmap](content/automation-roadmap.md):** what technology could do for the
   shop, ranked by money back per dollar spent and by whether the data exists.
4. **[Marketing kickstart](content/marketing-plan.md):** the first 30 days, one outcome, one
   number to watch, nothing paid.
5. **[Questions for the owner](content/questions-for-the-owner.md):** seven answers only the shop
   can give. They decide what gets built first.

## Where everything is

### Business and market research

| Page | What it answers |
| :---- | :---- |
| [Research summary](content/research-summary.md) | What the research found, with opportunities ranked and open questions |
| [Business baseline](content/holms-baseline.md) | What the shop offers and says about itself today |
| [Brand profile](content/brand-profile.md) | Identity, values, tone, contact details and services on one page |
| [Industry operations](content/industry-operations.md) | How independent repair and tire shops run in Canada and the Lower Mainland (cited, long) |
| [Competitive landscape](content/competitive-landscape.md) | Who competes for Delta, Ladner, Tsawwassen and Tilbury drivers, and where the open ground is |
| [Voice of the customer](content/user-research-synthesis.md) | What local drivers care about when choosing a shop, with four customer types |
| [Customer journeys](content/customer-journey.md) | Seven typical services from first contact to follow-up, with the friction points |

### Finding new customers

| Page | What it answers |
| :---- | :---- |
| [Fleet universe](content/fleet-universe.md) | Businesses within about 25 km of the shop that run vehicles it can service, with the sources behind each fact |
| [Switch signals](content/switch-signals.md) | What public information can and can't say about nearby fleets that might change provider |

On the website, the [**Findings**](https://cchalc.github.io/holms-mechanical/findings) pages
present this research interactively, built from the same sources:
- an overview of the key numbers and answers;
- *Why Tilbury*: who drives into the area, and which channel plays reach them;
- the ranked fleet prospects, with their switch signals and an area map;
- a replay of how the research was done.

### Marketing

| Page | What it answers |
| :---- | :---- |
| [Marketing kickstart](content/marketing-plan.md) | The 30-day plan: one outcome, one number, five free tools |
| [Brand brief](content/brand-brief.md) | How the shop sounds, one message per customer group, and the words to use and avoid |
| [Campaign: Keep Moving, See Everything](content/campaign-keep-moving.md) | A campaign built on the courtesy cars and the photo-and-video inspections |
| [Content calendar](content/content-calendar.md) | What to post each week in January 2027 |
| [First-week drafts](content/first-week-drafts.md) | Posts, a short video script, a profile description and a review request, ready to approve |
| [Marketing tools](content/marketing-tools.md) | Which free tool does which job, and its limits |
| [Blog and local SEO audit](content/blog-content-audit.md) | Which local searches the website can win, and what to fix first |
| [Social media audit](content/social-media-audit.md) | Every online profile scored against local competitors |

### Automation roadmap and data

| Page | What it answers |
| :---- | :---- |
| [Automation roadmap](content/automation-roadmap.md) | What to build first, what to build later, and what not to build |
| [Questions for the owner](content/questions-for-the-owner.md) | The seven questions that set the order |
| [Fleet use cases](content/use-cases-fleet.md) | Inspection (CVSE) reminders, service-due forecasts and a fleet customer portal |
| [Shop operations use cases](content/use-cases-shop-ops.md) | Following up declined work, the tire-season rush and stored tire sets |
| [Document use cases](content/use-cases-documents.md) | Checking supplier invoices against repair orders, and warranty and contract paperwork |
| [Data model](content/data-model.md) | How the shop's records fit together, with the repair order at the centre |

### Decisions

| Page | What it answers |
| :---- | :---- |
| [Decisions: what we chose and why](content/decisions.md) | Every piece of work, the options weighed, the choice made and the reason, and what happened |

Some words have a precise meaning here ("declined work", "due-soon", "margin leakage", "prospect").
They're defined in the [glossary](CONTEXT.md).

## How we decide

Every piece of work follows the same path, and each step is written down as it happens rather than
afterwards:

```text
goal  →  options  →  decision  →  what we did  →  what happened
          (✓ chosen, ✗ turned down, each with a reason)
```

- **The decisions page** ([`content/decisions.md`](content/decisions.md)) shows that record for the
  whole project, newest first. It's generated from the record, so nothing is left out, including
  ideas we dropped and why. Where a choice changed something, there's a link to the exact change.
- **The owner's input sets direction.** When a choice depends on what the business wants (for
  example: free tools only, publishing the shop's public facts, or which automation comes first),
  we ask first and record the answer as the reason.
- **We prefer what's feasible.** Ideas are ranked by value to the shop *and* by whether the data
  and tools exist today. A high-value idea that needs data the shop doesn't have yet is marked
  "later", not dropped.
- **We say what we won't build.** The roadmap has an explicit "don't build" list. One example is
  custom reminders, which the shop's existing software probably already does.

## How the work is organised

Work is tracked as GitHub **issues**: one issue per task, each with a discussion thread. Bigger
efforts are grouped under a **map** issue that lists its tasks:

| Map | What it covers |
| :---- | :---- |
| [#1 Automation roadmap](https://github.com/cchalc/holms-mechanical/issues/1) | Owner questions, the shop-data groundwork, and the first four prototypes |
| [#9 Marketing kickstart](https://github.com/cchalc/holms-mechanical/issues/9) | Owner sign-off, setup, weekly posts, videos, sign-ups, and the day-30 review |
| [#40 Customer acquisition](https://github.com/cchalc/holms-mechanical/issues/40) | Why Tilbury drivers would come to the shop, which nearby fleets might switch, and a findings app |

The same issues also appear as cards on a **Fizzy board**, for collaborators who prefer a board
view. GitHub is the record: if the board and an issue disagree, the issue wins.

## How to give feedback

- **On a task:** comment on its GitHub issue. That's where the work happens, so it gets seen.
- **On a page:** open its file on GitHub and comment on the related issue, or tell us directly.
  Pages change through reviewed pull requests, so nothing is edited out of sight.
- **On the questions for the owner:** answer them in the shared document we sent you, or in a
  comment on [issue #2](https://github.com/cchalc/holms-mechanical/issues/2).

## What stays private

This project is public, so it only ever contains information that's already public or written for
publication. Customer details, prices from suppliers, credentials and any sample documents you
share with us stay out of it. Every change is checked automatically before it's accepted.

## The Project room

The [**Project room**](https://cchalc.github.io/holms-mechanical/project) is the client's view of
the project, in five screens:
- an overview;
- a timeline of what happened;
- the workstreams;
- the decisions, with the options we chose and rejected, and why;
- a **choose** screen.

On the choose screen you mark each proposed marketing and operations initiative *Proceed*, *Not
now* or *Discuss*, with a note if you like. Your choices stay in your browser. To send them, copy
the share link or download the sheet. The share link carries every choice and note, so anyone
with the link can read them: send it only to us. We turn your choices into cards on the Fizzy
board. Nothing is sent anywhere until you share it.

## A guided tour

If someone has set the project up on your computer, `scripts/client-tour.sh` opens each of the
places above in order and explains them in a sentence each. `scripts/project-tour.sh` does the same
for the Project room.
