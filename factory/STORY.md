# The story of this run

> Published edition. The reporter role wrote this page for the owner when the run stopped on 2026-12-17. Links to files that are not published are removed, and the owner's own check notes and instructions are left out.

## After the run stopped
On 2026-12-30 the owner checked this version in his own Chrome. Findings D2 to D5 were confirmed fixed, D6 did not reproduce, and the reach limit in the README was accepted as a known Chrome limit. The remaining manual steps were waived by the owner.

## Where the run stands
The factory has finished its work on your Chrome extension and stopped. It now needs you. The extension is built and every automatic release step passed, but nobody has yet looked at this version in your own Chrome. The customer, the role that speaks for you, will not accept it until you do. Please try it and write down what you see.

Numbers: stages passed 7 of 7; tasks merged 22, parked 0, in progress 0, waiting 0; examples delivered 0 of 14, built but not verified 14; sessions used 340.

## The idea we started with
You asked for a Chrome extension that shows every open tab with AI in it: AI apps such as ChatGPT and Claude, sites with AI built in such as Gmail, and any site with an AI chatbot, banks included. You also wanted AI tabs to be hard to miss, and plain words on what each AI extension can reach. Your words are in [the seed](00-seed.md).

## What the factory made of it (stages 1 to 4)
- **The idea.** [The brief](01-idea-brief.md) settled on three ways to know a tab has AI: a sourced list of sites, requests seen in the tab's traffic, and known signs found in the page.
- **The evidence.** The validation says GO, with evidence grade C.
- **The finished product.** [The end state](03-end-state.md) and the screens describe one popup and a count on the toolbar icon.
- **The product case.** [The product case](04-prd.md) has 30 requirements, and its review approved it.

You tested the first full version in your own Chrome and found problems. The change requests since then shaped the rest of the work. The newest is CR-6: the popup must not claim more than it knows about what an AI extension can reach.

## The real design (stage 5)
[The architecture](05-design/ARCHITECTURE.md) is a plain JavaScript extension that Chrome loads straight from a folder. Site lists, wording and colours are data, kept apart from the code. Fixed rules decide every answer; no AI model runs in it. The design review and the security review approved it.

**The rule that changed most** is [when a count of tabs in reach is exact](05-design/adr/0005-extension-reach-in-two-states.md). Every open tab must be one the popup can judge. Otherwise the count says "at least".

**The main options rejected**
- TypeScript, build tools and outside test tools, because you asked for plain JavaScript with no added packages ([the stack decision](05-design/adr/0001-language-and-stack.md)).
- A new permission to see hidden tab addresses, because you decided against it.
- Listing the kinds of tab that make a count doubtful, because one nobody thought of would give a false exact count.

## The build so far
Everything is merged. Nothing is in progress, stuck or waiting.

**The release check.** The automatic release steps, E1 to E12, passed (C-0247 to C-0258). Most ran against a stand-in for Chrome, so they do not show the drawn popup, live sites or real timing. Part of step E6, on what extensions can reach, also ran in a real test browser (C-0252).

**Your examples.** All of them, X1 to X14, are built and not yet verified. Each depends on step E13, your look in your own Chrome, which is marked MANUAL. So none is delivered.

**Merged: the version you tested**
- [T-001](tasks/T-001.md), the walking skeleton, a thin first version (C-0008).
- [T-002](tasks/T-002.md), the site lists (C-0016), and [T-003](tasks/T-003.md), the chatbot vendor rules (C-0025).
- [T-004](tasks/T-004.md), the wording, colours and permission explanations (C-0033).
- [T-005](tasks/T-005.md), turning the evidence for a tab into an answer (C-0051).
- [T-006](tasks/T-006.md), the check for known signs inside a page (C-0066).
- [T-007](tasks/T-007.md), checking new pages with no click (C-0075), and [T-008](tasks/T-008.md), "Check all tabs" (C-0085).
- [T-009](tasks/T-009.md) and [T-010](tasks/T-010.md), the main screen (C-0093, C-0104).
- [T-011](tasks/T-011.md), the lists of AI extensions, sensitive sites and Chrome's own AI features (C-0115).
- [T-012](tasks/T-012.md), [T-013](tasks/T-013.md) and [T-014](tasks/T-014.md), the other popup sections (C-0123, C-0137, C-0141).
- [T-015](tasks/T-015.md), a replay of each step from install to removal, and the install page (C-0145).

**Merged: the work since your test**
- [T-016](tasks/T-016.md), a test that looks for passwords and keys left in the product's files (C-0150).
- [T-017](tasks/T-017.md), AWS sign-in tabs and the code hosting heading (C-0171).
- [T-018](tasks/T-018.md), a stricter rule for chatbot signs (C-0180).
- [T-019](tasks/T-019.md), the Google Maps label (C-0187).
- [T-020](tasks/T-020.md), your "on our list" wording and the new colours (C-0195).
- [T-021](tasks/T-021.md), the corrected reach of AI extensions (C-0225).
- [T-022](tasks/T-022.md), drawing that answer and testing it in a real Chrome (C-0236).

## What went wrong and what we learned
**Fixed, for you to confirm: the popup understated what an AI extension can reach.** The popup said an AI extension could reach none of the open tabs, when it could reach some. T-021 and T-022 carry the fix. It passed with a test extension, not with yours. The lesson is to show what is not known as not known, and to test in a real Chrome.

**Solved: two statements about reach could be false (T-021).** The judge, the factory's final reviewer, stopped the run. The popup would say an extension can reach "any website", which is too much, and could show an exact count that was too low. You reopened the run with CR-6, and the new words and rule are built. The lesson is to list what is known to be safe and treat everything else with caution.

**Solved: a false all-clear about sensitive tabs (T-017).** The judge stopped the run because the list misses some sites. T-020 put in new words. The lesson is to say "none on our list" when the answer comes from a list.

**Solved: T-017 could not pass its check.** The gate, the program that decides what may pass, refused it (C-0157) although its tests succeeded. One word in the check was the cause. The lesson is to write checks in a form the gate can read.

**Solved: T-013 could not be merged.** Its last check failed (C-0132, C-0133). By the judge's account, that session used a newer version of Node, the program that runs the tests. The lesson is to use one version.

**Solved: T-005 could not be merged.** The likely cause, by the developer's notes, is that the factory's own record files had been saved with the product code and clashed. The lesson is to keep them apart.

**Solved: stage 1 did not pass in its allowed rounds.** The brief was rewritten and then accepted. The lesson is to answer every numbered finding.

## Where the details are
| File | What it holds |
| --- | --- |
| [00-seed.md](00-seed.md) | The owner's ask and examples, edited for publication. |
| [01-idea-brief.md](01-idea-brief.md) | The brief. |
| [03-end-state.md](03-end-state.md) | The walkthrough, step by step, with each step's check. |
| [04-prd.md](04-prd.md) | The product case: every requirement and its check. |
| [05-design/](05-design/) | The architecture, the threat model and the decisions (ADRs). |
| [tasks/](tasks/) | One card for each piece of work, with the developer's notes. |
| [gate-report.md](gate-report.md) | The gate's last report. |
