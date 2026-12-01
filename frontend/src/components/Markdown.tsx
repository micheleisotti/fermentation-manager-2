/**
 * Minimal Markdown for the manual (2.3.2): headings, paragraphs, bullet and numbered lists, tables,
 * **bold**, `code`, [links](url) and line breaks ("\" at the end of a line). Text only: no HTML is injected.
 */
import { Fragment, type ReactNode } from "react";

function inline(text: string, key = 0): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0, m: RegExpExecArray | null, k = key;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) out.push(<b key={k++}>{t.slice(2, -2)}</b>);
    else if (t.startsWith("`")) out.push(<code key={k++} className="mono">{t.slice(1, -1)}</code>);
    else { const mm = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(t)!; out.push(<a key={k++} href={mm[2]} target="_blank" rel="noreferrer">{mm[1]}</a>); }
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const withBreaks = (lines: string[]) => lines.map((l, i) => (
  <Fragment key={i}>{inline(l.replace(/\\$/, ""))}{i < lines.length - 1 && (l.endsWith("\\") ? <br /> : " ")}</Fragment>));

export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0, key = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    const h = /^(#{1,4})\s+(.*)$/.exec(l);
    if (h) {
      const lvl = h[1].length, Tag = (["h1", "h2", "h3", "h4"] as const)[lvl - 1];
      blocks.push(<Tag key={key++} className={`md-h${lvl}`}>{inline(h[2])}</Tag>); i++; continue;
    }
    if (l.trim().startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        const cells = lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        if (!cells.every((c) => /^:?-{3,}:?$/.test(c))) rows.push(cells);
        i++;
      }
      const [head, ...body] = rows;
      blocks.push(<div key={key++} className="table-wrap"><table className="data md-table">
        <thead><tr>{head.map((c, j) => <th key={j}>{inline(c)}</th>)}</tr></thead>
        <tbody>{body.map((r, j) => <tr key={j}>{r.map((c, n) => <td key={n}>{inline(c)}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }
    const li = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(l);
    if (li) {
      const ordered = /\d+\./.test(li[2]);
      const items: string[] = [];
      while (i < lines.length) {
        const m = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(lines[i]);
        if (!m) break;
        items.push(m[3]); i++;
      }
      const List = ordered ? "ol" : "ul";
      blocks.push(<List key={key++} className="md-list">{items.map((t, j) => <li key={j}>{inline(t)}</li>)}</List>);
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\||\s*([-*]|\d+\.)\s)/.test(lines[i])) { para.push(lines[i]); i++; }
    blocks.push(<p key={key++} className="md-p">{withBreaks(para)}</p>);
  }
  return <div className="md">{blocks}</div>;
}
