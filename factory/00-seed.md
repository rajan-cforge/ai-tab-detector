# Seed: AI presence in Chrome, version 2

## The ask
The owner's words, from three messages in December 2026. Personal sites are replaced by neutral examples for publication, and one example (X3) that named a personal account is left out:

> detection an AI agent in every chrome tab - so whetehr AI agent is running on website or its inbuilt in the tab itself, or an AI extension

> in my chrome, show me all AI enabled tabs, which means sites like chatgpt, claude, geini, cursor, lovable , replit and so on , plus all sites that have AI chatbots enabled. Even banking sites should be considered, example, https://finance.example is a full Ai app and it was not tagged.

> too many say unknown. Example gmail has geini enabled [...] the look and feel is too plain , its all feels very easy to miss

> What "AI extension access: yes" means- this can be improved to make it clear what this means

## Examples
- X1: chatgpt.com, claude.ai and gemini.google.com show as AI apps.
- X2: cursor.com, lovable.dev and replit.com show as AI apps.
- X4: mail.google.com shows as AI-enabled because Gemini is built into Gmail.
- X5: photos.google.com shows as AI-enabled because of its built-in AI features.
- X6: www.intercom.com shows as a site with an AI chatbot, naming the vendor.
- X7: aistudio.google.com, platform.claude.com, claude.com and auth.openai.com show as AI apps. Version 1 missed all four.
- X8: For each AI extension, such as Claude in Chrome, the popup says in plain words what it may do, on how many tabs, and which sensitive sites it can reach (banking, email, cloud consoles, local development servers). A bare "yes" is not acceptable.
- X9: With more than 60 tabs open, the top of the popup shows a summary, AI tabs stand out at a glance, and tabs with no finding are folded rather than listed one by one.
- X10: A tab that was open before the extension started does not stay "unknown"; the owner has one way to check all such tabs at once.

## Constraints
Carried from version 1. Written by Claude; the owner confirms or edits them before starting the run.
- Chrome, Manifest V3. Plain JavaScript modules, no bundler, no npm dependencies. Tests run with `node --test`.
- Nothing leaves the browser: no page content, address or finding is sent anywhere, and the extension makes no network calls of its own.
- It never blocks or changes a request, and never stores what the user types or reads.
- Every detection rule is data with a source link, and classification is deterministic.
- Each answer says how it is known: seen in this tab's traffic, or known from a sourced list. "Unknown" never means "no AI".
- It asks for the fewest permissions that answer the examples, and explains each one in the popup.

## Evidence
- What version 1 got right and wrong in a real Chrome, in notes that are not published.
