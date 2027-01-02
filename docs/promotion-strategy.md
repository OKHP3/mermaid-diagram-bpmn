# BPMN for Mermaid — Promotion Strategy

Status snapshot and decision memo. Written 2026-08-06. Supersede this file's "current state" section as items close; keep the rest as the living playbook.

---

## Current plan: 2027-01-01

This section replaces every earlier draft, date and status in this file and in Phase E of
`app/docs/competitive-landscape.md`. Nothing has been posted from here. Jamie posts.

### Where each step stands

| Step from the August plan | State | Evidence |
|---|---|---|
| Publish to npm | Done | 0.4.1 is `latest`. A clean install with Mermaid 13.0.0 drew all 16 examples on 2026-12-31 |
| Check #7699, #2623 and #660 for replies | Done | Read on 2026-12-31. See below |
| Retire the BABOK coverage claim | Done | 2026-08-07 |
| Add real-world examples | Done | 16 Workbench examples, among them onboarding, order to cash, an insurance claim and cookies |
| Make a stranger's first click work | Done | Checked on the live site on 2026-12-31: the fixed pages answer 200 with their own title, description and image. The 15 skill pages get the same with the change that carries this line |
| Find post angles | Done | Backlog below |
| LinkedIn post | Ready for Jamie | Copy below |
| Listed in Mermaid's docs | Waiting for Mermaid | [PR 9633](https://github.com/mermaid-js/mermaid/pull/9633) adds this project and Mermaid Theme Builder to the community integrations. Open, no comments yet |
| Show HN | Jamie has to write it | Hacker News does not allow generated text in posts or comments |

### Replies upstream, #9252 read again on 2027-01-01

- No answer from @knsv to this project on #7699, #2623 or #660. #7699 carries `needs: decision`.
- The conversation is on [#9252](https://github.com/mermaid-js/mermaid/issues/9252). @filipsajdak, a collaborator, agreed to
  the keyword move and asked for the layout generator and checks when the port starts.
- @akdkara shared a [working branch](https://github.com/akdkara/mermaid-bpmn/tree/feature/7699_bpmn-diagram) for Mermaid 13 there. The order-to-cash text from this project
  showed that it refused lanes inside a sub-process, which its author then fixed.
- The layout question in that issue waits for @knsv.
- The generator and the checks that @filipsajdak asked for are on main, in [`app/src/lib/__tests__/upstream/`](../app/src/lib/__tests__/upstream/README.md).
  The comment that tells them so is written. Jamie posts it.

### LinkedIn post

Attach the image of the 17 lines and their diagram. Post the comment right after the post goes live.
Thursday, January 28, 2027, at noon Central, is the suggested time, because Jamie has another article going out at 8 that morning.
Check the version number and the other facts again that week.

> People have been asking for BPMN in Mermaid since 2018. I saw the gap, and in May I started building it.
>
> BPMN for Mermaid turns plain text into a process diagram. Lanes show who does the work, gateways show the decisions, and messages show what passes between the parties. The 17 lines in the image are the whole source for the diagram below them. They live in a repo, show up in a diff, and a reviewer can comment on line 9.
>
> The drawing turned out to be the smaller half.
>
> Somebody still has to ask the people who do the work what they do, in what order, and what happens when it goes wrong. Then they have to write it down so others can check it. That's the part I know best, so the project also carries 15 agent skills for it, from the first interview to the published record.
>
> Where it stands, plainly: version 0.4.1 is on npm and needs Mermaid 13. It covers a documented BPMN 2.0 descriptive subset, and the syntax can still change before 1.0. GitHub won't draw it inside a README today, so there's a playground that runs in your browser with no account.
>
> I'm not alone in this. Andreas Emrich, Filip Sajdak, Arian Treffer and others are working on BPMN for Mermaid in the open, and a first-party version is under discussion. My plugin used the same keyword as that proposal. In 0.4.0 I moved mine, so theirs has a clear path.
>
> If you document processes, take one you know well and try it. Then tell me the first thing that reads wrong.
>
> #BPMN #Mermaid #ProcessDocumentation #OpenSource

First comment:

> Try it in the browser: https://okhp3.github.io/mermaid-diagram-bpmn/
> Source, install guide and the skills: https://github.com/OKHP3/mermaid-diagram-bpmn

Alt text for the image:

> Seventeen lines of process-map text above the diagram drawn from them. In the pool Web Shop, Sales checks an order. If it is in stock, Warehouse packs the goods and ships. If not, the order is declined.

### Show HN

The [guidelines](https://news.ycombinator.com/newsguidelines.html) say not to put generated text in posts, and not to post generated or
AI-edited comments. The earlier draft was written with an AI, so it has been removed. Jamie writes the title, the text and every reply.
The [Show HN rules](https://news.ycombinator.com/showhn.html) also ask for something people can try without signing up, and forbid asking friends for votes.

Suggested time: Friday, January 29, 2027, 8 to 10 AM Pacific, the day after LinkedIn. Submit the playground or the repository, not the project page.

Facts to write from:

| Topic | Fact |
|---|---|
| What it is | A diagram type for Mermaid 13, as an external plugin. Text in, SVG or text characters out |
| How it works | A hand-written TypeScript parser that reports every line it cannot read, its own layout with routed connectors, no bpmn-js |
| Scope | A documented BPMN 2.0 descriptive subset. Not an engine. The plugin has no BPMN XML. A skill converts `.bpmn` files |
| Limits | Left to right only. Syntax can change before 1.0. GitHub, Notion and Obsidian do not load it |
| Others | #7699 (Andreas Emrich), #9252 (Filip Sajdak), `mermaid-bpmn` (Arian Treffer), the @akdkara branch, `bpmn-skill` (rwspatin) |
| Likely questions | Why not BPMN XML? Why not PlantUML? What happens when Mermaid ships its own? Was AI used to build it? |

### Post backlog

| Angle | Kind | Evidence | State | Length | Call to action |
|---|---|---|---|---|---|
| The diagram was the smaller half | Surprising | README, "Why this exists" | confirmed, used above | medium | Try one process you know |
| I published a keyword first, then gave it up | Surprising | DEC-039 and the thread on #9252 | told in the launch post, no separate post planned | short | Read the thread |
| A made-up coffee roaster found a gap in somebody else's code | Story | @akdkara's reply on #9252 | confirmed, tell it with their consent | short | Open the order-to-cash example |
| One cookie recipe at four levels of detail | Teaching | `docs/guide/cookies.md` | confirmed | medium | Open the cookie example |
| "Agreement sent" is not "agreement signed" | Lesson | The vendor onboarding walkthrough | confirmed, fictional supplier | medium | Open the walkthrough |

### What comes next

The steps above bring visitors. These find out whether the project helps somebody who has a process to explain,
and give each later post one useful page to link to. In order of value:

| # | Task | Who it helps, and why now | Effort | Done when | By |
|---|---|---|---|---|---|
| 1 | Link the two issue forms from the Workbench and the README | First visitors. The post asks for "the first thing that reads wrong", and the page gave no place to say it | Built with the change that carries this line | A visitor gets from a diagram to the right form in one click, with a reminder to change real names | January 5, before the post |
| 2 | Give each Workbench example its own address, text and preview picture | Whoever gets a link to one example. It previews as "Workbench" today, and task 3 links to examples | Medium. One pull request | The 16 examples answer 200 and preview with their own diagram | January 18 |
| 3 | Write two teaching posts from the backlog: cookies, and "sent is not signed" | People who document processes and won't install anything | Small. One sitting | Text, image and alt text are ready for Jamie | January 20 and 27 |
| 4 | Decide from what happened, on one page | Jamie. A date makes it possible to stop | Small | Issues, questions, stars, and npm downloads since January 1, session findings if there are any, and one decision: continue, change or stop | February 24 |

The dates for task 3 are when the drafts are ready. The two posts go out after the launch.

For task 4, GitHub and npm already show Jamie the counts. The January 1 values from GitHub are saved outside this repository. The npm one still has to be read. The site gets no counter.

Left out on purpose:

- **Watching five people document a process they know.** It matters more than tasks 2 to 4, and its preparation is separate work on
  the [study protocol](experience-evaluation.md#five-person-formative-study). It waits for people whom Jamie invites.
- **A post about the keyword.** The launch post already tells it.
- **Skill directories.** See [skill catalog listings](skill-catalog-listings.md).

### After posting

- [ ] LinkedIn URL and time
- [ ] LinkedIn replies after 12 hours
- [ ] Show HN URL and time, with nothing else posted that day
- [ ] Show HN replies after 12 hours

## npm release: 2026-12-31

[Plugin 0.4.1 shipped on npm](https://www.npmjs.com/package/@okhp3/mermaid-diagram-bpmn/v/0.4.1).
For current install commands, use the [embedding guide](guide/embedding.md#which-version-to-use).
It pairs 0.4.1 with Mermaid 13 and 0.1.1 with Mermaid 12.4.1.

## Update: 2026-12-23

Read this before using anything below. The rest of this memo is the 2026-08-06 record.

- The npm 404 is closed. `@okhp3/mermaid-diagram-bpmn@0.1.1` was published on 2026-08-06.
- That release fails on Mermaid 13. Version 0.2.0 replaces it and is on npm. Name version 0.2.0 or later in every install command.
- [#9252](https://github.com/mermaid-js/mermaid/issues/9252) proposes a first-party BPMN diagram with the keyword `bpmn-beta`, which this plugin had until 0.3.0. See `docs/strategy.md`.
- Public claim: "a documented BPMN 2.0 descriptive subset".

## Current state (as of 2026-08-06)

- GitHub: [OKHP3/mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn) at 4 stars, 0 forks, 0 watchers. Normal for a three-month solo prototype, not itself a signal of a problem.
- Per `docs/version-checklist.md`, the prototype link was posted to [mermaid-js/mermaid#7699](https://github.com/mermaid-js/mermaid/issues/7699), [#2623](https://github.com/mermaid-js/mermaid/issues/2623), and #660 on 2026-08-05.
- **Open gap:** the README instructs `npm install @okhp3/mermaid-diagram-bpmn`. Verified against the npm registry on 2026-08-06: the package is not published (404). `V0.9` in `docs/version-checklist.md` already tracks this, blocked on adding `NPM_TOKEN` and running `publish-npm.yml` (workflow_dispatch or a GitHub Release).
- No maintainer reply confirmed yet on #7699/#2623/#660 as of this writing; needs a direct check, tooling in this session couldn't pull comment text.

## The real competitive landscape

Not bpmn-js (GUI toolkit, different category) or draw.io/PlantUML (already scoped correctly in `docs/strategy.md`). The live competitive signal is a parallel upstream proposal:

| Item | Detail |
|---|---|
| Issue | [mermaid-js/mermaid#7699](https://github.com/mermaid-js/mermaid/issues/7699) |
| Author | Andreas Emrich, DFKI |
| Opened | 2026-05-02 |
| Status | Approved, contributor needed |
| Backing | Academic paper: Emrich, A., Hollax, J. (2025). *Domain-Specific Languages for Business Process Modeling: Mermaid Diagrams for BPMN*, DFKI |
| Stated intent | "I will try and implement it myself" |
| Syntax approach | Metadata-heavy, type annotations on every node |

`process-map` targets the same upstream slot with a readability-first syntax. `docs/strategy.md` already has an engagement plan for this issue (don't publish a competing proposal before a working prototype exists; share the prototype once the plugin is wired at V0.6; frame as an alternative syntax, not a rejection). That trigger was met and executed on 2026-08-05.

## Options considered

| Option | What it means | Tradeoff |
|---|---|---|
| A. Fix, then wave | Publish to npm now, verify no dismissive maintainer reply on #7699, then sequence LinkedIn → one public-distribution push | Slight delay, but nobody hits a broken install in front of the audience that matters most |
| B. Go loud now, patch in parallel | Start LinkedIn/HN this week, publish npm in parallel | Faster visibility, risks a maintainer or early adopter hitting the 404 while credibility is still being formed |
| C. Go quiet, wait for Emrich | Hold all promotion until #7699 gets a maintainer response | Avoids looking like a race against a competing proposal, but cedes the "showed up first with something working" framing already earned |

**Recommendation: Option A.** The #7699 comment is already live and irreversible. A stranger who follows that link today and hits a 404 on the README's first command is the worst available first impression, worse than posting nothing. Publishing to npm is minutes of work (workflow already built) against a comment that's already public.

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| Emrich's proposal gets a maintainer green light before further engagement | Check #7699 for replies now. A second comment once npm + demo hold up is fair game; no need to wait for v1.0 grammar hardening |
| LinkedIn posts read as self-promotion to an enterprise-architecture professional network | Build-in-public narrative, not launch announcement. Link in a comment, not the opening line. Space posts out and mix with non-project content |
| ~~BP-SKILL differentiation claim (an unsupported zero-coverage and ecosystem-size assertion)~~ — **retired 2026-08-07**: at least two BABOK-implementing skill packages were found; claim has been removed from all user-visible app copy; defensible claim is "lifecycle-complete, BPMN-integrated" | Do not reuse the retired uniqueness or ecosystem-size assertions in any external post; use the corrected positioning in `docs/strategy.md` §BP-SKILL positioning |
| npm 404 undermines trust with Mermaid maintainers and technical reviewers, the exact audience deciding between two proposals | Publish to npm before any further promotion push |
| Personal brand posting bleeds into the day-job identity on LinkedIn | Keep examples generic, no employer references, consistent with existing personal/work separation practice |

## Next actions

- [x] (0.1.1, 2026-08-06) Fire `publish-npm.yml` via `workflow_dispatch` (dry_run: false) or cut a GitHub Release to close the npm 404. Highest-leverage item; already blocking a live, public link.
- [x] (2026-12-31) Check #7699, #2623, #660 for maintainer replies since 2026-08-05.
- [x] ~~Re-verify the retired BABOK coverage figure~~ — claim retired 2026-08-07; corrected positioning ("lifecycle-complete, BPMN-integrated") in place across all user-visible app copy.
- [x] (2026-12-31) Once npm is live, run `okhp3-linkedin-angles` against the repo plus the #7699 engagement to seed candidate post angles.
- [ ] (copy and dates in the current plan above) Sequence the wider push: LinkedIn build-in-public post first (lower risk), then one public-distribution channel (HN, Reddit, or Product Hunt — pick one), only after a stranger's first click actually works end to end.
- [x] Add 1-2 real-world example diagrams beyond purchase-approval (already flagged as a V0.9 gap). This is what a reviewer pastes their own use case against in the first five minutes.

## GitHub star-growth reference (2026 practice)

For a project this early, growth is a positioning and distribution problem, not a virality problem:

1. Clarify positioning above the fold in the README — what it is, who it's for, why it differs, what to click next.
2. Optimize the README for conversion — headline, visual proof, use-case bullets, quick start that actually works, community proof.
3. Launch in waves, not bursts — warm support, then one public-distribution push, then follow-up content.
4. Pick one primary channel per push, matched to intent (HN for technical novelty, Reddit for storytelling, Product Hunt for polish).
5. Reply fast in the first 12 hours of any public post.
6. Convert social proof to search proof — comparison pages, tutorials, FAQs, teardowns.
7. Keep the project visibly alive — recent commits, answered issues, updated roadmap and changelog.

Source: [GitHub Star Growth: 9 Levers That Compound in 2026](https://dev.to/iris1031/github-star-growth-9-levers-that-compound-in-2026-15d).
