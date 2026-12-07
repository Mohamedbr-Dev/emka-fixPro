// Takes from the web app the texts this app uses, and adds its own (mobile.json).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const web = path.join(root, "../../frontend-web/frontend-web/public/locales");
const own = JSON.parse(fs.readFileSync(path.join(root, "src/locales/mobile.json"), "utf8"));

const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? files(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []);
const code = files(path.join(root, "src")).map((f) => fs.readFileSync(f, "utf8")).join("\n");

for (const lang of ["fr", "en", "ar"]) {
  const texts = JSON.parse(fs.readFileSync(path.join(web, lang, "common.json"), "utf8"));
  const result = {};
  for (const [group, entries] of Object.entries(texts)) {
    for (const [key, value] of Object.entries(entries)) {
      const keys = typeof value === "object" ? Object.entries(value).map(([k, v]) => [`${key}.${k}`, v]) : [[key, value]];
      for (const [name, text] of keys) {
        if (!code.includes(`"${group}.${name}"`)) continue;
        const parts = name.split(".");
        let node = (result[group] ??= {});
        while (parts.length > 1) node = node[parts[0]] ??= {}, parts.shift();
        node[parts[0]] = text;
      }
    }
  }
  result.mobile = Object.fromEntries(Object.entries(own).map(([key, value]) => [key, value[lang]]));
  fs.writeFileSync(path.join(root, `src/locales/${lang}.json`), JSON.stringify(result, null, 2) + "\n");
}
