import {fill} from "./text.js";

// Screens S3 and S4 as plain data. `data` holds the data files chromeAi and
// permissions; `manifestPermissions` is the manifest's permissions, then its host
// permissions. All lists share one date (tests/core/about.test.js).
export function buildAboutModel({data, words, manifestPermissions}) {
  const {s1, s3, s4, howKnown} = words;
  const {date, features} = data.chromeAi;
  const names = features.map((feature) => feature.name).join(", ");
  return {
    browserRow: {
      header: s3.header,
      text: fill(s3.text, {names}),
      sources: features.map(({name, sources}) => ({name, urls: sources})),
    },
    about: {
      line: s4.line + " · " + fill(s4.listDate, {date}),
      howKnown: [howKnown.list, howKnown.traffic, howKnown.marker],
      noFinding: s1.noFinding.sentences,
      permissions: manifestPermissions.map((permission) =>
        ({permission, sentence: data.permissions.own[permission]})),
      lastLine: s4.lastLine,
    },
  };
}
