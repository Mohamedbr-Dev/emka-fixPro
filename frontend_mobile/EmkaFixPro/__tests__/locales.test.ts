import fs from "fs";
import path from "path";

const root = path.join(__dirname, "..", "src");
const locales = ["fr", "en", "ar"].map((l) => JSON.parse(fs.readFileSync(path.join(root, "locales", `${l}.json`), "utf8")));

const flat = (node: object, prefix = ""): string[] =>
  Object.entries(node).flatMap(([k, v]) => (typeof v === "object" ? flat(v, `${prefix}${k}.`) : [prefix + k]));

const sources = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sources(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []);
const code = sources(root).map((f) => fs.readFileSync(f, "utf8")).join("\n");

test("the three languages have the same texts", () => {
  const [fr, en, ar] = locales.map((l) => flat(l).sort());
  expect(en).toEqual(fr);
  expect(ar).toEqual(fr);
});

test("every text used exists", () => {
  const known = new Set(flat(locales[0]));
  const groups = Object.keys(locales[0]).join("|");
  const used = [...code.matchAll(new RegExp(`"((?:${groups})\\.[\\w.]+)"`, "g"))].map((m) => m[1]);
  expect(used.length).toBeGreaterThan(80);
  expect(used.filter((key) => !known.has(key))).toEqual([]);
});

test("variables are the same in every language", () => {
  const get = (l: any, key: string) => key.split(".").reduce((n, k) => n[k], l) as string;
  const names = (text: string) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort().join();
  const wrong = flat(locales[0]).filter((key) => new Set(locales.map((l) => names(get(l, key)))).size > 1);
  expect(wrong).toEqual([]);
});
