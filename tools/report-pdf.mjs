// Turns REPORT.md into report.pdf with headless Chrome. No packages.
// Usage: npm run report   (set CHROME for another browser path)
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const md = readFileSync(join(root, 'REPORT.md'), 'utf8');

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function inline(s) {
  const codes = [];
  s = s.replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(esc(c)) - 1}\u0000`);
  s = esc(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/(^|[\s(])_([^_]+)_/g, '$1<em>$2</em>')
    .replace(/(https?:\/\/[^\s<)\\]+)/g, '<a href="$1">$1</a>')
    .replace(/\\(\s|$)/g, '<br>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
}

const lines = md.split(/\r?\n/);
const out = [];
for (let i = 0; i < lines.length; ) {
  const line = lines[i];
  if (!line.trim()) { i++; continue; }
  const h = line.match(/^(#{1,3}) (.*)$/);
  if (h) {
    const tag = 'h' + h[1].length;
    const cls = /^Appendix A/.test(h[2]) ? ' class="break"' : '';
    out.push(`<${tag}${cls}>${inline(h[2])}</${tag}>`); i++; continue;
  }
  if (line.startsWith('|')) {
    const rows = [];
    while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++]);
    const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim()));
    const body = rows.slice(2).map((r) => '<tr>' + cells(r).map((c) => `<td>${c}</td>`).join('') + '</tr>');
    out.push('<table><thead><tr>' + cells(rows[0]).map((c) => `<th>${c}</th>`).join('') +
      '</tr></thead><tbody>' + body.join('') + '</tbody></table>');
    continue;
  }
  if (line.startsWith('>')) {
    const buf = [];
    while (i < lines.length && lines[i].startsWith('>')) buf.push(lines[i++].replace(/^>\s?/, ''));
    out.push(`<blockquote>${inline(buf.join(' '))}</blockquote>`); continue;
  }
  const list = line.match(/^(\s*)(-|\d+\.) /);
  if (list) {
    const ordered = list[2] !== '-';
    const items = [];
    while (i < lines.length && lines[i].trim() && (/^(-|\d+\.) /.test(lines[i]) || /^\s/.test(lines[i]))) {
      const m = lines[i].match(/^(-|\d+\.) (.*)$/);
      if (m) items.push(m[2]); else items[items.length - 1] += ' ' + lines[i].trim();
      i++;
    }
    const tag = ordered ? 'ol' : 'ul';
    out.push(`<${tag}>${items.map((t) => `<li>${inline(t)}</li>`).join('')}</${tag}>`); continue;
  }
  const buf = [];
  while (i < lines.length && lines[i].trim() && !/^(#|\||>|-|\d+\. )/.test(lines[i])) buf.push(lines[i++]);
  if (!buf.length) buf.push(lines[i++]);
  out.push(`<p>${inline(buf.join(' '))}</p>`);
}

const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>AmpWatch report</title><style>
@page { size: A4; margin: 16mm 17mm; }
body { font: 10pt/1.4 Calibri, "Segoe UI", Arial, sans-serif; color: #222; }
h1 { font-size: 18pt; margin: 0 0 4px; color: #b4532a; }
h2 { font-size: 13pt; margin: 14px 0 4px; border-bottom: 1px solid #ddd; padding-bottom: 2px; }
h3 { font-size: 11pt; margin: 10px 0 3px; }
p, ul, ol { margin: 4px 0; } li { margin: 1px 0; }
table { border-collapse: collapse; width: 100%; margin: 6px 0; font-size: 9pt; page-break-inside: avoid; }
th, td { border: 1px solid #ccc; padding: 3px 5px; text-align: left; vertical-align: top; }
th { background: #f6efe9; }
code { font: 8.5pt Consolas, monospace; background: #f3f3f3; padding: 0 2px; }
blockquote { margin: 6px 0; padding: 6px 10px; border-left: 4px solid #b4532a; background: #fff6ee; }
a { color: #b4532a; text-decoration: none; }
.break { page-break-before: always; }
</style></head><body>${out.join('\n')}</body></html>`;

const dir = mkdtempSync(join(tmpdir(), 'ampwatch-report-'));
const htmlPath = join(dir, 'report.html');
writeFileSync(htmlPath, html);

const chrome = [process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome'].find((p) => p && existsSync(p));
if (!chrome) { console.error('Chrome not found: set CHROME to its path.'); process.exit(1); }

const pdf = join(root, 'report.pdf');
execFileSync(chrome, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer',
  `--user-data-dir=${join(dir, 'profile')}`, `--print-to-pdf=${pdf}`, pathToFileURL(htmlPath).href],
  { stdio: 'ignore' });
rmSync(dir, { recursive: true, force: true });
const pages = (readFileSync(pdf, 'latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
console.log(`report.pdf written: ${pages} pages`);
