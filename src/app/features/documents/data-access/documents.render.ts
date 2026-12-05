import type { TemplateInput } from './documents.models';

/**
 * Demo-mode certificate rendering: the same layout and escaping rules as the server (D040), with a
 * placeholder box instead of the QR image. Real certificates are rendered by the API.
 */
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&#34;');

const TOKEN = /\{\{\s*([^{}]*?)\s*\}\}/g;

export function fill(text: string, vars: Record<string, string>): string {
  let out = '';
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    out += esc(text.slice(last, m.index)) + esc(vars[m[1]] ?? '');
    last = m.index! + m[0].length;
  }
  return out + esc(text.slice(last));
}

export function fillPlain(text: string, vars: Record<string, string>): string {
  return text.replace(TOKEN, (_, k: string) => vars[k] ?? '');
}

export function paragraphs(body: string, vars: Record<string, string>): string {
  return body
    .replace(/\r\n/g, '\n')
    .split('\n\n')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${fill(p, vars).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

const MM: Record<string, [string, string]> = {
  A4: ['210mm', '297mm'],
  A5: ['148mm', '210mm'],
  Letter: ['215.9mm', '279.4mm'],
};
export const STAMP = '<!--stamp-->';

export interface PageHeader {
  school: string;
  contact: string;
}

export function renderPage(
  t: Pick<TemplateInput, 'title' | 'body' | 'signatory' | 'page_size' | 'orientation'>,
  header: PageHeader,
  vars: Record<string, string>,
  verifyUrl: string,
  code: string,
): string {
  let [w, h] = MM[t.page_size] ?? MM['A4'];
  if (t.orientation === 'landscape') [w, h] = [h, w];
  return (
    `<section class="cert" style="width:${w};height:${h};page:${t.page_size}-${t.orientation}">` +
    `<div class="frame">${STAMP}<header><h1>${esc(header.school)}</h1>` +
    (header.contact ? `<p class="sub">${esc(header.contact)}</p>` : '') +
    `</header><div class="meta"><span>No. ${esc(vars['certificate.serial_no'] ?? '')}</span>` +
    `<span>Date: ${esc(vars['certificate.date'] ?? '')}</span></div>` +
    `<h2>${fill(t.title, vars)}</h2><div class="body">${paragraphs(t.body, vars)}</div>` +
    `<footer><div class="verify"><div class="qr">QR</div><span>Scan or visit<br>${esc(verifyUrl)}` +
    `<br>Code <b>${esc(code)}</b></span></div>` +
    `<div class="sign"><div class="line"></div>${esc(t.signatory)}</div></footer></div></section>`
  );
}

const CSS = `
@page A4-portrait { size: A4 portrait; margin: 0 } @page A4-landscape { size: A4 landscape; margin: 0 }
@page A5-portrait { size: A5 portrait; margin: 0 } @page A5-landscape { size: A5 landscape; margin: 0 }
@page Letter-portrait { size: Letter portrait; margin: 0 } @page Letter-landscape { size: Letter landscape; margin: 0 }
* { box-sizing: border-box }
html, body { margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact }
body { font-family: Georgia, 'Times New Roman', serif; color: #1f2933; background: #fff }
.cert { padding: 10mm; break-after: page; overflow: hidden }
.cert:last-child { break-after: auto }
.frame { position: relative; height: 100%; border: 3px double #6b7280; padding: 12mm 14mm; display: flex; flex-direction: column }
header { text-align: center; border-bottom: 1px solid #d1d5db; padding-bottom: 4mm }
h1 { margin: 0; font-size: 22pt }
.sub { margin: 1mm 0 0; font-size: 9.5pt; color: #52606d }
.meta { display: flex; justify-content: space-between; font-size: 10pt; color: #3e4c59; margin-top: 4mm }
h2 { text-align: center; font-size: 17pt; margin: 8mm 0 6mm; text-transform: uppercase; letter-spacing: .12em; text-decoration: underline; text-underline-offset: 4px }
.body { flex: 1; font-size: 12.5pt; line-height: 1.85; text-align: justify }
.body p { margin: 0 0 4mm }
footer { display: flex; justify-content: space-between; align-items: flex-end; gap: 8mm }
.verify { display: flex; align-items: center; gap: 3mm; font: 8pt/1.4 Arial, sans-serif; color: #52606d; max-width: 60% }
.qr { width: 24mm; height: 24mm; border: 1px dashed #9aa5b1; display: grid; place-items: center; font: bold 9pt Arial, sans-serif }
.sign { text-align: center; font-size: 11pt; min-width: 50mm }
.sign .line { border-top: 1px solid #1f2933; margin-bottom: 2mm; margin-top: 16mm }
.stamp { position: absolute; top: 40%; left: 50%; transform: translate(-50%, -50%) rotate(-20deg); font: bold 54pt Arial, sans-serif;
  color: rgba(185, 28, 28, .28); border: 6px solid rgba(185, 28, 28, .28); padding: 2mm 8mm; letter-spacing: .1em }
`;

export function documentHtml(pages: string[], revoked: boolean[] = []): string {
  const body = pages
    .map((p, i) => (revoked[i] ? p.replace(STAMP, '<div class="stamp">REVOKED</div>') : p))
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Certificate</title><style>${CSS}</style></head><body>${body}</body></html>`;
}
