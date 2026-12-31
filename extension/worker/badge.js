import theme from "../data/theme.js";
import words from "../data/words.js";

const ICON_SIZES = [16, 32];

// The AI tab count on the toolbar icon: violet, grey at 0, "99+" from 100.
export async function setBadge(chromeApi, aiCount) {
  const text = aiCount >= 100 ? words.badge.max : String(aiCount);
  const color = aiCount > 0 ? theme.badge.ai : theme.badge.zero;
  await Promise.all([
    chromeApi.action.setBadgeText({text}),
    chromeApi.action.setBadgeBackgroundColor({color}),
    chromeApi.action.setBadgeTextColor({color: theme.badge.text}),
    chromeApi.action.setTitle({title: words.badge.title.replace("{n}", String(aiCount))}),
  ]);
}

function glyphImage(size) {
  const context = new OffscreenCanvas(size, size).getContext("2d");
  context.fillStyle = theme.colours.app;
  context.font = size + "px sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(theme.glyphs.app, size / 2, size / 2, size);
  return context.getImageData(0, 0, size, size);
}

// The toolbar icon is drawn, not shipped as a file. Without OffscreenCanvas, as under
// Node, Chrome's default icon stays.
export async function drawIcon(chromeApi) {
  if (typeof OffscreenCanvas === "undefined") {
    return;
  }
  const imageData = Object.fromEntries(ICON_SIZES.map((size) => [size, glyphImage(size)]));
  await chromeApi.action.setIcon({imageData});
}
