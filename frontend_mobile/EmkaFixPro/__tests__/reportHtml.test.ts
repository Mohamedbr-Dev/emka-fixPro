import { reportHtml } from "../src/reportHtml";

const report = { id: 1, date_creation: "2026-11-22", type: "Sécurité <b>", contenu: "Ligne 1\nLigne <script>2</script>", auteur: null };

test("the text cannot become markup", () => {
  const html = reportHtml(report, { author: "Karim", date: "22 novembre 2026", rtl: false });
  expect(html).not.toContain("<script>");
  expect(html).not.toContain("<b>");
  expect(html).toContain("Ligne &lt;script&gt;2&lt;/script&gt;");
  expect(html).toContain("22 novembre 2026 · Karim");
});

test("Arabic is printed right to left", () => {
  expect(reportHtml(report, { author: "", date: "", rtl: true })).toContain('dir="rtl"');
});
