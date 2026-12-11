// Downloads a certificate as a PDF or as an editable Word (.docx) file.
//
// Both start from the certificate as drawn on screen (<CertificateDocument>, rendered
// off-screen by CertificateDownloads.jsx), so they match the preview and the website:
//   • PDF  — the whole A4 page captured at print resolution, with the QR code clickable.
//   • Word — the security background, logo, seals, signature and QR code as pictures,
//            and every line of wording as ordinary, editable Word text. The signature,
//            seal and QR row sits in the page footer so it stays at the bottom of the page
//            however the wording above it is edited.
//
// Loaded on demand (dynamic import), so these libraries never reach the public website.
import { toJpeg, toPng, getFontEmbedCSS } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
  AlignmentType, BorderStyle, Document, Footer, Header, HorizontalPositionRelativeFrom, ImageRun, LeaderType,
  Packer, Paragraph, TabStopType, Table, TableCell, TableRow, TextRun, TextWrappingType, VerticalAlign,
  VerticalPositionRelativeFrom, WidthType,
} from 'docx';
import { PAGE_W, PAGE_H, longDate } from '../components/certificate/CertificateDocument';
import { isPlaceholder } from '../lib/format';

const NAVY = '0B1A2E';
const INK = '24344A';
const MUTED = '4A586C';
const EMERALD = '0A6B54';
const RED = 'A32A1E';
const SERIF = 'Garamond';
const SANS = 'Arial';

const TWIP = 15; // twentieths of a point per CSS pixel (96 dpi)
const real = (v) => typeof v === 'string' && v.trim() !== '' && !isPlaceholder(v);
const half = (px) => Math.round(px * 1.5); // CSS px → Word half-points

/** "QMS/26Q00001" + "Acme Pvt Ltd" → "QMS-26Q00001 Acme Pvt Ltd" (safe on Windows, macOS and phones). */
export function certificateFileName(cert, ext) {
  const base = [cert.number, cert.organisation].filter(Boolean).join(' ')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120) || 'QELITE certificate';
  return `${base}.${ext}`;
}

function saveBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

/** Waits until the off-screen certificate has its fonts, pictures and final text size. */
export async function whenReady(page) {
  await document.fonts?.ready;
  await Promise.all([...page.querySelectorAll('img')].map((im) => (im.complete ? null : im.decode().catch(() => null))));
  await nextFrame();
  await nextFrame();
  await document.fonts?.ready;
}

const bytes = async (dataUrl) => new Uint8Array(await (await fetch(dataUrl)).arrayBuffer());

/** Font rules for the certificate typefaces only, computed once per export. */
async function fontCss(page) {
  try {
    return await getFontEmbedCSS(page);
  } catch {
    return undefined; // pictures still render, with fallback fonts
  }
}

// ─── PDF ────────────────────────────────────────────────────
export async function downloadPdf(page, { cert, issuer, verifyHref, save }) {
  await whenReady(page);
  const fontEmbedCSS = await fontCss(page);
  const jpeg = await toJpeg(page, { pixelRatio: 3, quality: 0.93, backgroundColor: '#ffffff', fontEmbedCSS, cacheBust: false });

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  pdf.addImage(jpeg, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');

  // Make the QR code clickable as well as scannable
  const qr = page.querySelector('[data-cert-part="qr"]');
  if (qr && verifyHref) {
    const p = page.getBoundingClientRect();
    const r = qr.getBoundingClientRect();
    const mm = (px, total, size) => (px / total) * size;
    pdf.link(mm(r.left - p.left, p.width, 210), mm(r.top - p.top, p.height, 297), mm(r.width, p.width, 210), mm(r.height, p.height, 297), { url: verifyHref });
  }

  pdf.setProperties({
    title: `${cert.title || 'Certificate'} ${cert.number || ''} — ${cert.organisation || ''}`.trim(),
    subject: [cert.standard, cert.standardTitle].filter(Boolean).join(' — '),
    author: issuer,
    creator: issuer,
    keywords: ['QELITE', cert.number, cert.standard].filter(Boolean).join(', '),
  });
  await (save || saveBlob)(pdf.output('blob'), certificateFileName(cert, 'pdf'));
}

// ─── Word ───────────────────────────────────────────────────
async function capture(node, fontEmbedCSS, pixelRatio = 4) {
  if (!node) return null;
  const { width, height } = node.getBoundingClientRect();
  if (!width || !height) return null;
  const data = await bytes(await toPng(node, { pixelRatio, fontEmbedCSS, cacheBust: false }));
  return { data, width: Math.round(width), height: Math.round(height) };
}

/** Draws an already-loaded <img> (logo, signature) at its on-page size. html-to-image
 *  would crop an SVG without intrinsic dimensions, so pictures are drawn directly. */
async function captureImage(el, pixelRatio = 4) {
  if (!el) return null;
  const { width, height } = el.getBoundingClientRect();
  if (!width || !height) return null;
  if (!el.complete) await el.decode().catch(() => null);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  const ctx = canvas.getContext('2d');
  // object-contain: keep the picture's proportions inside its box
  const nw = el.naturalWidth || width;
  const nh = el.naturalHeight || height;
  const fit = Math.min(canvas.width / nw, canvas.height / nh);
  const dw = el.naturalWidth ? nw * fit : canvas.width;
  const dh = el.naturalHeight ? nh * fit : canvas.height;
  ctx.drawImage(el, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
  const data = await bytes(canvas.toDataURL('image/png'));
  return { data, width: Math.round(width), height: Math.round(height) };
}

const picture = (img, scale = 1) =>
  new ImageRun({ type: 'png', data: img.data, transformation: { width: Math.round(img.width * scale), height: Math.round(img.height * scale) } });

const runOptions = (text, o = {}) =>
  ({ text, font: o.font || SERIF, size: half(o.px || 16), bold: o.bold, italics: o.italics, color: o.color || NAVY, allCaps: o.caps, characterSpacing: o.spacing });
const run = (text, o) => new TextRun(runOptions(text, o));

/** Text with line breaks kept (the organisation's address is often two or three lines). */
const lines = (text, o) => String(text || '').split(/\r?\n/).filter((l) => l.trim() !== '').map((l, i) => new TextRun({ ...runOptions(l, o), break: i ? 1 : 0 }));

const para = (children, o = {}) =>
  new Paragraph({
    alignment: o.align || AlignmentType.CENTER,
    spacing: { before: (o.before || 0) * TWIP, after: (o.after || 0) * TWIP, line: o.line },
    indent: o.indent,
    tabStops: o.tabStops,
    border: o.border,
    keepNext: o.keepNext,
    children: Array.isArray(children) ? children : [children],
  });

const NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE };

export async function downloadDocx(page, { cert, template, issuer, host, email, verifyHref, notice, save }) {
  await whenReady(page);
  const t = template || {};
  const sig = t.signatory || {};
  const accent = String(t.accent || `#${EMERALD}`).replace('#', '');
  const fontEmbedCSS = await fontCss(page);

  // Background: the security paper, frame and any status watermark, without the wording
  const background = await bytes(await toJpeg(page, {
    pixelRatio: 2,
    quality: 0.9,
    backgroundColor: '#ffffff',
    fontEmbedCSS,
    cacheBust: false,
    filter: (n) => !(n instanceof HTMLElement && n.dataset.certLayer === 'content'),
  }));
  const [logo, seals, qr, signature] = await Promise.all([
    captureImage(page.querySelector('[data-cert-part="logo"]')),
    capture(page.querySelector('[data-cert-part="seals"]'), fontEmbedCSS),
    capture(page.querySelector('[data-cert-part="qr"]'), fontEmbedCSS, 6),
    captureImage(page.querySelector('[data-cert-part="signature"]')),
  ]);

  // ── Body: every line is ordinary Word text ──
  const contentWidth = (PAGE_W - 140) * TWIP;
  const dateIndent = ((PAGE_W - 140 - 540) / 2) * TWIP;
  // Same line lengths as the PDF (max-width of each block, centred)
  const measure = (maxPx) => ({ left: ((PAGE_W - 140 - maxPx) / 2) * TWIP, right: ((PAGE_W - 140 - maxPx) / 2) * TWIP });
  const dates = [
    ['Date of initial registration', cert.issueDate],
    ['First surveillance audit on or before', cert.surveillance1],
    ['Second surveillance audit on or before', cert.surveillance2],
    ['Re-certification due', cert.expiryDate],
  ].filter(([, v]) => v);

  const body = [
    logo ? para(picture(logo)) : t.showLogo === false ? para(run(' ', { px: 50 })) : para(run(issuer, { px: 28, bold: true })),
    para(run(cert.title || 'Certificate of Registration', { px: 44, italics: true }), { before: 14 }),
    para(run('This is to certify that', { px: 16.5, italics: true, color: INK }), { before: 12 }),
    para(run(cert.organisation || '', { px: 30, bold: true, caps: true }), { before: 6, indent: measure(620) }),
    real(cert.address) ? para(lines(cert.address, { px: 12.5, bold: true, caps: true, color: INK }), { before: 4 }) : null,
    para([
      run((t.assessedLine || 'Has been assessed and certified by {issuer}').replace('{issuer}', issuer), { px: 16.5, color: INK }),
      new TextRun({ ...runOptions(t.requirementsLine || 'as meeting the requirements of:', { px: 16.5, color: INK }), break: 1 }),
    ], { before: 14 }),
    para(run(cert.standard || '', { px: 46, bold: true }), { before: 12 }),
    real(cert.standardTitle) ? para(run(`(${cert.standardTitle})`, { px: 21, bold: true, color: accent }), { before: 4 }) : null,
    para(run(t.scopeLine || 'for the following scope of activities:', { px: 15.5, italics: true, color: INK }), { before: 14 }),
    para(lines(cert.scope, { px: 13.5, bold: true, caps: true }), { before: 4, indent: measure(610) }),
    para([
      run('Certificate No.', { px: 13, caps: true, color: INK, spacing: 28 }),
      run('  ::  ', { px: 17, bold: true, color: accent }),
      run(cert.number || '', { px: 17, bold: true }),
    ], { before: 16 }),
    ...dates.map(([label, value], i) =>
      para([run(label, { px: 16, italics: true, color: INK }), run(`\t${longDate(value)}`, { px: 16, bold: true })], {
        align: AlignmentType.LEFT,
        before: i ? 4 : 12,
        indent: { left: dateIndent, right: dateIndent },
        tabStops: [{ type: TabStopType.RIGHT, position: contentWidth - dateIndent, leader: LeaderType.DOT }],
      })),
    real(t.propertyNote) ? para(run(t.propertyNote, { px: 13.5, bold: true }), { before: 14, indent: measure(560) }) : null,
    notice ? para(run(notice, { px: 11, bold: true, color: RED, font: SANS }), { before: 10 }) : null,
  ].filter(Boolean);

  // ── Footer: signatory · seals · QR, then the verification line and small print ──
  const colWidths = [3600, 2700, contentWidth - 6300];
  const cell = (children, width, align = VerticalAlign.BOTTOM) =>
    new TableCell({ children, width: { size: width, type: WidthType.DXA }, verticalAlign: align, borders: NO_BORDERS });
  const left = AlignmentType.LEFT;
  const signatory = [
    para(signature ? picture(signature) : run(' ', { px: 30 }), {
      align: left,
      indent: { right: colWidths[0] - 190 * TWIP },
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: NAVY, space: 2 } },
    }),
    real(sig.name) ? para(run(sig.name, { px: 13, bold: true }), { align: left, before: 3 }) : null,
    para(run(real(sig.designation) ? sig.designation : 'Authorised Signatory', { px: 12.5, italics: true, color: INK }), { align: left, before: real(sig.name) ? 0 : 3 }),
    para(run(issuer, { px: 9.5, bold: true, caps: true, font: SANS, spacing: 10 }), { align: left, before: 3 }),
    para(run([host, email].filter(real).join('  ·  '), { px: 9.5, color: INK, font: SANS }), { align: left }),
  ].filter(Boolean);
  const sealCell = [
    seals ? para(picture(seals)) : para(run('')),
    real(t.accreditationCode) ? para(run(t.accreditationCode, { px: 9, bold: true, font: SANS }), { before: 3 }) : null,
  ].filter(Boolean);
  const qrCell = qr && t.showQr !== false
    ? [para(picture(qr), { align: AlignmentType.RIGHT }), para(run('SCAN TO VERIFY', { px: 8.5, bold: true, color: MUTED, font: SANS, spacing: 20 }), { align: AlignmentType.RIGHT, before: 2 })]
    : [para(run(''))];

  const verifyLine = (t.verifyNote || '').replace('{site}', host);
  const footer = [
    new Table({
      width: { size: contentWidth, type: WidthType.DXA },
      columnWidths: colWidths,
      borders: NO_BORDERS,
      rows: [new TableRow({ children: [cell(signatory, colWidths[0]), cell(sealCell, colWidths[1]), cell(qrCell, colWidths[2])] })],
    }),
    verifyLine ? para(run(verifyLine, { px: 14, bold: true, italics: true, color: accent }), { before: 8 }) : null,
    real(t.footer) ? para(run(t.footer, { px: 8.5, color: MUTED, font: SANS }), { before: 3 }) : null,
  ].filter(Boolean);

  // The security background sits in the header, behind the text, so editing the
  // wording never moves it.
  const header = new Header({
    children: [new Paragraph({
      spacing: { before: 0, after: 0, line: 20 },
      children: [new ImageRun({
        type: 'jpg',
        data: background,
        transformation: { width: PAGE_W, height: PAGE_H },
        floating: {
          horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: 0 },
          verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: 0 },
          behindDocument: true,
          allowOverlap: true,
          lockAnchor: true,
          wrap: { type: TextWrappingType.NONE },
        },
        altText: { name: 'Certificate background', title: 'Certificate background', description: `${issuer} certificate security background` },
      })],
    })],
  });

  const doc = new Document({
    creator: issuer,
    title: `${cert.title || 'Certificate'} ${cert.number || ''}`.trim(),
    subject: [cert.organisation, cert.standard].filter(Boolean).join(' — '),
    keywords: ['QELITE', cert.number, cert.standard].filter(Boolean).join(', '),
    description: `Editable copy of ${issuer} certificate ${cert.number || ''}. The online register at ${verifyHref} is the authoritative record.`,
    styles: { default: { document: { run: { font: SERIF, color: NAVY }, paragraph: { spacing: { after: 0 } } } } },
    sections: [{
      properties: {
        page: {
          size: { width: 11906, height: 16838 },
          margin: { top: 56 * TWIP, bottom: 40 * TWIP, left: 70 * TWIP, right: 70 * TWIP, header: 0, footer: 40 * TWIP },
        },
      },
      headers: { default: header },
      footers: { default: new Footer({ children: footer }) },
      children: body,
    }],
  });
  await (save || saveBlob)(await Packer.toBlob(doc), certificateFileName(cert, 'docx'));
}
