export default {
  "s1": {
    "title": "AI Tab Detector",
    "tabsOpen": "{n} tabs open",
    "tiles": {
      "ai": "AI tabs",
      "noFinding": "no finding",
      "notChecked": "not checked yet",
      "cantCheck": "can't be checked"
    },
    "box": {
      "ask": "{n} tabs opened before this extension started have not been checked yet.",
      "button": "Check all tabs",
      "running": "Checking {i} of {n}…",
      "finished": "✓ Check finished.",
      "cantCheck": "{n} tabs can't be checked.",
      "failed": "{n} tabs could not be checked just now. Press \"Check all tabs\" again."
    },
    "groups": {
      "app": "AI APPS · {n}",
      "enabled": "AI-ENABLED SITES · {n}",
      "chatbot": "SITES WITH AN AI CHATBOT · {n}"
    },
    "appLabel": "AI app: {product}",
    "enabledLabel": "{aiNamed} in {product}",
    "widgetLabel": "Chat widget by {vendor}, which offers the AI agent {agent}",
    "agentLabel": "AI agent {agent} by {vendor} is running on this page",
    "sourceControl": "source ⌄",
    "sourceLine": "Source: {link}",
    "zeroAiTabs": "None of your open tabs matched an AI rule.",
    "noFinding": {
      "line": "{n} tabs with no finding",
      "sentences": [
        "No finding means none of our rules matched this tab. The site may still use AI that is not on our lists.",
        "An AI extension may still be able to reach these tabs; see the AI extensions section."
      ]
    },
    "cantCheck": {
      "line": "{n} tabs that can't be checked",
      "asleepPart": "{n} asleep",
      "restrictedPart": "{n} Chrome does not allow",
      "restricted": "Chrome does not let extensions read this page.",
      "asleep": "This tab is asleep; open it and it is checked by itself."
    },
    "error": "Could not read your tabs. Close this popup and open it again. If this stays, reload the extension at chrome://extensions."
  },
  "s2": {
    "header": "AI EXTENSIONS · {n}",
    "listed": "AI extension · on our sourced list",
    "nameMatch": "Looks like an AI extension (name match)",
    "reach": "Chrome lets this extension read and change what is on the page on {n} of your {total} open tabs.",
    "showAll": "Show all {n} ⌄",
    "fullAtZero": "It can reach almost any website you open; Chrome closes a few, such as its Web Store.",
    "partly": {
      "title": "REACH PARTLY KNOWN",
      "reach": "Chrome lets this extension read and change what is on the page on at least {n} of your {total} open tabs. It may reach more: Chrome does not tell us every site.",
      "reachAtZero": "Chrome does not tell us which of your open tabs this extension can reach. It may still read and change pages.",
      "details": "To see its sites, open chrome://extensions, then Details on this extension."
    },
    "mayAlso": "It may also:",
    "sensitive": {
      "header": "SENSITIVE TABS ON OUR LIST IT CAN REACH · {n}",
      "banking": "Banking · {n}",
      "email": "Email · {n}",
      "cloud": "Cloud consoles · {n}",
      "code": "Code hosting and developer accounts · {n}",
      "local": "Local development servers · {n}",
      "more": "+{n} more",
      "noneOpen": "none on our list open now",
      "noneInReach": "No tab on our list of sensitive sites is within its reach right now.",
      "partlyHeader": "SENSITIVE TABS WE KNOW IT CAN REACH · {n}",
      "partlyNone": "none known",
      "partlyNoneLine": "none known; it may reach more"
    },
    "footer": "This is what Chrome permits, not what the extension is doing right now. Its own per-site approvals are not visible to us.",
    "empty": "We found none of the AI extensions on our list switched on.",
    "limit": "One that is not listed and whose name does not suggest AI would not appear here.",
    "error": "Could not read your extensions, so this section is not checked."
  },
  "s3": {
    "header": "BUILT INTO CHROME ITSELF",
    "text": "Chrome has its own AI features, apart from any tab: {names}. On or off in this profile: not checked. Chrome gives extensions no way we found to see this.",
    "sourcesControl": "Sources ⌄"
  },
  "s4": {
    "line": "About these answers",
    "listDate": "Lists dated {date}",
    "howKnownHeader": "HOW EACH ANSWER IS KNOWN",
    "noFindingHeader": "WHAT \"NO FINDING\" MEANS",
    "permissionsHeader": "WHAT THIS EXTENSION ASKED CHROME FOR",
    "lastLine": "Nothing leaves your browser: this extension makes no network calls of its own."
  },
  "s5": {
    "hover": "{n} AI tabs open",
    "max": "99+"
  },
  "howKnown": {
    "list": {
      "name": "Known from a sourced list",
      "key": "the tab's address is on our list of AI sites."
    },
    "traffic": {
      "name": "Seen in this tab's traffic",
      "key": "the tab contacted a listed AI or chat vendor."
    },
    "marker": {
      "name": "Sourced marker seen in the page",
      "key": "a marker is a name or tag that a known vendor's code leaves in a page; we found one and keep only the rule's name."
    }
  },
  "loading": {
    "count": "–",
    "tabs": "Reading your tabs…",
    "extensions": "Reading your extensions…"
  },
  "badge": {
    "max": "99+",
    "title": "{n} AI tabs open"
  }
};
