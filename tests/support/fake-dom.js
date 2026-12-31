// A minimal fake document, enough to run render.js and popup.js in Node. An
// element's `textContent` is its own text only. `click` and `press` stand in for
// the user: as in a browser, only an enabled button turns a key into a click.

const FOCUSABLE = ["button", "a"];

function element(doc, tagName) {
  const properties = {};
  const listeners = [];
  const node = {
    tagName,
    attributes: {},
    children: [],
    textContent: "",
    style: {
      properties,
      setProperty(name, value) {
        properties[name] = value;
      },
    },
    setAttribute(name, value) {
      node.attributes[name] = String(value);
    },
    getAttribute: (name) => node.attributes[name] ?? null,
    append(...nodes) {
      node.children.push(...nodes);
    },
    replaceChildren(...nodes) {
      if (walk(node).slice(1).includes(doc.activeElement)) {
        doc.activeElement = doc.body;
      }
      node.children = nodes;
    },
    // Only the one form render.js uses: "[name]".
    querySelectorAll: (selector) =>
      walk(node).slice(1).filter((item) => selector.slice(1, -1) in item.attributes),
    addEventListener(type, fn) {
      listeners.push({type, fn});
    },
    focus() {
      if (canFocus(node)) {
        doc.activeElement = node;
      }
    },
    click() {
      if (!("disabled" in node.attributes)) {
        listeners.filter(({type}) => type === "click").forEach(({fn}) => fn({type: "click"}));
      }
    },
    press(key) {
      listeners.filter(({type}) => type === "keydown").forEach(({fn}) => fn({key}));
      if (tagName === "button" && ["Enter", " "].includes(key)) {
        node.click();
      }
    },
  };
  return node;
}

export function canFocus(node) {
  return FOCUSABLE.includes(node.tagName) && !("disabled" in node.attributes)
    && (node.tagName !== "a" || "href" in node.attributes)
    && node.attributes.tabindex !== "-1";
}

export function fakeDocument(ids = ["s1", "s2", "s3", "s4"]) {
  const doc = {createElement: (tagName) => element(doc, tagName)};
  const byId = new Map(ids.map((id) => [id, element(doc, "section")]));
  doc.documentElement = element(doc, "html");
  doc.body = element(doc, "body");
  doc.activeElement = doc.body;
  doc.getElementById = (id) => byId.get(id) || null;
  return doc;
}

// Every element under a node, the node first, in drawing order.
export function walk(node) {
  return [node, ...node.children.flatMap(walk)];
}

// The elements under a node whose class list holds a name.
export function byClass(node, name) {
  return walk(node).filter((item) => (item.attributes.class || "").split(" ").includes(name));
}

// All the text under a node, in drawing order.
export function allText(node) {
  return walk(node).map((item) => item.textContent).join("");
}
