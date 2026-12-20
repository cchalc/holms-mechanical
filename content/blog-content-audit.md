---
title: "Blog and local SEO audit"
summary: "What Holm's Mechanical publishes, which searches it is built to win, and the content and technical gaps worth fixing before any marketing push."
date: 2026-12-19
tags: [seo, content, blog, holms-mechanical, audit]
draft: false
---

# Blog and local SEO audit

The blog is the clearest view of where Holm's (or its SEO agency) is putting marketing effort. The
effort goes almost entirely into **local "service + Delta, BC" search**. This audit covers the
blog, the programmatic location pages that sit beside it, and the on-page basics. It follows the
SEO-audit method: keywords, on-page, content gaps, technical checks. It uses the crawl of
holmsmechanical.ca and its Yoast sitemaps from 2026-12-19.

## 1. Inventory

The site has 16 posts, all in a single "Blog" category, all authored as "Holm's Mechanical", and
all published in 2026.

| Published | Title | Pattern |
| :--- | :--- | :--- |
| 2026-01-14 | Vehicle Repair Near Me At Holm's Mechanical In Delta, BC | near-me |
| 2026-02-20 | Auto Repair Near Me In Delta, BC | near-me |
| 2026-03-05 | Oil Change Services Near Me In Delta, BC | near-me |
| 2026-04-08 | Automotive Repair Near Me in Delta, BC | near-me |
| 2026-05-08 | Brake Pad Replacement at Holm's Mechanical in Delta, BC | service + city |
| 2026-06-08 | Engine Diagnostic Service in Delta, BC | service + city |
| 2026-07-03 | Suspension Repair at Holm's Mechanical in Delta, BC | service + city |
| 2026-07-20 | Transmission Service in Delta, BC | service + city |
| 2026-08-06 | Car Overheating Repair in Delta, BC | service + city |
| 2026-08-18 | Steering System Repair in Delta, BC | service + city |
| 2026-09-09 | Car Repair Near Me in Delta, BC | near-me |
| 2026-10-07 | Check Engine Light Diagnosis in Delta, BC | service + city |
| 2026-10-20 | Radiator Repair in Delta, BC | service + city |
| 2026-11-08 | Exhaust System Repair at Holm's Mechanical in Delta, BC | service + city |
| 2026-11-16 | Know Your Vehicle Inside and Out | brand / educational |
| 2026-12-06 | Auto Service That Fits Your Everyday Life | brand / convenience |

**Cadence.** Posts went out monthly from January to June, then about twice a month from July. That
pace is steady and clearly scheduled, which points to an agency content calendar.

**Format.** A sample post (check-engine light) runs about 900 words. It carries Article,
FAQPage and Breadcrumb structured data and links to the matching service page. That is solid
on-page practice.

## 2. Which searches the content targets

Five posts compete for "auto / car / vehicle / automotive repair near me in Delta, BC", nearly the
same query. They will **cannibalize each other**: Google tends to pick one URL per intent, so
the other four add little. The rest of the posts each take one service (brakes, transmission,
radiator and so on), and every one also has a service page targeting the same term.

What is **missing** is everything a driver searches before they know which repair they need, and
everything seasonal:

| Gap | Why it matters here | Evidence |
| :--- | :--- | :--- |
| Winter tire rules and changeover timing | BC requires winter tires or chains on most designated highways from Oct 1 to Apr 30. October and April are peak tire months. Holm's sells 23 tire brands and free storage, yet has no tire post | [industry page](industry-operations) |
| All-weather vs winter vs all-season for the Lower Mainland | The most common tire question in coastal BC, where snow is occasional and rain constant | [voice-of-customer](user-research-synthesis) |
| Out-of-province inspection ("moving to BC") | A legal trigger with a deadline that brings in new residents with no shop loyalty yet. Holm's has a service page but no explainer | [customer journey](customer-journey) |
| CVSE commercial inspections and fleet uptime | Fleet is the newest bet (Nov 2026), and the shop sits in Tilbury beside more than 300 businesses. There is no B2B content at all | [baseline](holms-baseline) |
| EV and hybrid ownership (brakes, tires, 12 V battery, cabin filter) | EV Service page added Dec 2026. BC has Canada's highest ZEV share. No supporting post | [industry page](industry-operations) |
| Dealer vs independent, and warranty myths | "Will an independent void my warranty?" is a classic objection. Holm's is new-car-warranty approved and offers the NAPA 10/400 warranty, but no post says so | [baseline](holms-baseline) |
| Proof content: digital inspection reports, courtesy cars, real jobs | Reviews praise the video and photo inspection reports and the courtesy cars, the shop's strongest differentiators. The blog never shows them | [baseline](holms-baseline) |

The two most recent posts ("Know Your Vehicle Inside and Out", "Auto Service That Fits Your
Everyday Life") are the first to move from keyword pages toward brand and convenience messaging.
That is the right direction.

## 3. Programmatic location pages

Beside the blog, a `location_served` content type holds **210 pages**: 14 services (oil change,
exhaust, diesel, alternator, auto electrician, engine, cooling, tires and so on) × 15 localities.
The localities are Vancouver, Burnaby, New Westminster, Richmond, Surrey, South Surrey, Newton,
Panorama Ridge, Sunshine Hills, North Delta, Ladner, Tsawwassen, Tilbury, Saint Helens Park and
Point Roberts. They were published in batches between April and December 2026.

Findings:

- **The pages are near-duplicates.** Comparing the Ladner and Burnaby oil-change pages, 122 of
  126 substantive lines are identical; only the place name changes. Google's spam policy names
  "multiple … pages targeted at specific regions or cities that funnel users to one page" and
  "substantially similar" pages as doorway abuse. ([Google Search Central, spam policies](https://developers.google.com/search/docs/essentials/spam-policies); [doorway update](https://developers.google.com/search/blog/2015/03/an-update-on-doorway-pages))
  This is a real ranking risk for the whole domain, not just for these pages.
- **Some localities are a stretch.** Point Roberts is in Washington State. Vancouver and Burnaby
  are 30–45 minutes away, unless the 30 km valet pickup is the selling point. If it is, the pages
  should say so.
- **There is a slug typo.** Two Point Roberts and New Westminster variants use `new-westminister`
  while three use `new-westminster`.

The better pattern is a few genuinely local pages: South Delta (Ladner and Tsawwassen), North
Delta, Tilbury and Annacis businesses, and Richmond via the Massey and George Massey corridor.
Each would carry real local detail: drive or valet time, courtesy-car logistics, local reviews,
and photos of jobs from that area.

## 4. Technical and on-page checks

| Check | Result |
| :--- | :--- |
| Title and meta description | Present and keyword-led. Homepage title: "Auto Repair & Tire Shop in Delta, BC" |
| H1 | Exactly one on the homepage |
| robots.txt / sitemap | Open. Yoast sitemap index with post, page, promotion and location sitemaps |
| Structured data | **No LocalBusiness / AutoRepair schema on the homepage.** WebSite, WebPage and Breadcrumb only. Posts carry Article and FAQPage |
| NAP consistency | The site says "#7 – 7504 Vantage Place". Google and LinkedIn listings vary (unit 6 vs 7), and GBP hours (opens 7:30) disagree with the site (7:00) |
| Review widget | The site shows older Google snapshots (4.5/84 and 4.6/107) while Maps shows 4.7/113. The widget looks stale |
| Booking conversion | The form has UTM capture (good), but no date or time selection, so every lead needs a callback |

## 5. What to do (quick wins vs strategic)

**Quick wins (this month)**
1. Add `AutoRepair` LocalBusiness schema (hours, geo, NAP, aggregateRating via the review
   widget). Then align hours and unit number across the site, GBP, LinkedIn and directories.
2. Consolidate the five "repair near me" posts into one strong page with 301 redirects.
3. Fix the `new-westminister` slugs. Drop or noindex the Point Roberts pages.
4. Publish two seasonal posts on a fixed calendar: **"BC winter tire rules and when to
   change over"** (September) and **"Spring changeover and tire storage"** (March). Both should
   link to booking.

**Strategic (this quarter)**
1. Replace the 210 city pages with 4–6 real local hubs, each with unique proof.
2. Build content pillars that match the strongest differentiators and the newest bets:
   *Transparent inspections* (show the DVI), *Keep moving* (courtesy cars and valet), *Fleet
   uptime* (CVSE and maintenance plans for Tilbury businesses), *EV and hybrid care*, and
   *Protect your warranty* (new-car warranty plus NAPA 10/400).
3. Make the blog feed social (see the [social media audit](social-media-audit)). Each post
   becomes a short video or carousel showing a real inspection.

## Sources

- holmsmechanical.ca: `/blog/`, `/blog/page/2/`, `/check-engine-light-diagnosis-in-delta-bc/`,
  `post-sitemap.xml`, `page-sitemap.xml`, `location_served-sitemap.xml`,
  `/oil-change-near-me-ladner-bc/`, `/oil-change-near-me-burnaby-bc/`, `robots.txt`. All accessed
  2026-12-19.
- Google Search Central, "Spam policies for Google web search" (doorway abuse), accessed
  2026-12-19.
- Google Search Central Blog, "An update on doorway pages" (2015-03), accessed 2026-12-19.
