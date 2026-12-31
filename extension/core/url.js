// The address as a URL object, or null when it does not parse.
export function parseAddress(text) {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}

// The host in the one form every matcher expects: lower case, no trailing dot.
export function hostOf(address) {
  return address.hostname.toLowerCase().replace(/\.$/, "");
}

// The scheme, host, port and path of a tab's address, or null when it has none we can read.
// The path is for matching only: it is never stored or shown (INV-6).
export function tabHost(tab) {
  const address = parseAddress(tab.url || tab.pendingUrl);
  if (address === null) {
    return null;
  }
  return {
    scheme: address.protocol.slice(0, -1),
    host: hostOf(address),
    port: address.port,
    path: address.pathname,
  };
}

export function isWeb(where) {
  return where !== null && (where.scheme === "http" || where.scheme === "https");
}
