import type { Report } from "./types";

const escape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// A report as a page to print: dark text on white paper.
export function reportHtml(report: Report, { author, date, rtl }: { author: string; date: string; rtl: boolean }) {
  return `<!doctype html><html dir="${rtl ? "rtl" : "ltr"}"><head><meta charset="utf-8">
<style>body{font-family:sans-serif;color:#14202b;margin:48px;line-height:1.5}h1{font-size:22px;margin:0}p.meta{color:#52626f;margin:4px 0 24px}p.text{white-space:pre-wrap}</style>
</head><body><h1>${escape(report.type ?? "")}</h1><p class="meta">${escape([date, author].filter(Boolean).join(" · "))}</p><p class="text">${escape(report.contenu)}</p></body></html>`;
}
