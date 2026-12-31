// Puts each value in its {place}, as plain text and once only. A place without a
// value stays visible.
export function fill(template, values) {
  return template.replace(/\{(\w+)\}/g, (place, name) =>
    (Object.hasOwn(values, name) ? String(values[name]) : place));
}

// A sort order that does not depend on the user's language.
export function compare(a, b) {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}
