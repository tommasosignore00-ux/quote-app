import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

const PAGE_WIDTH_PX = 800;
// A4 proportions, rounded down so that a one-page quote never spills on a second page.
const PAGE_HEIGHT_PX = 1130;
const TIMEOUT_MS = 30_000;

/**
 * Nothing in the quote may run. This is a policy and not a sandbox without scripts because
 * in Safari such a sandbox also silences html2canvas' own listeners: it waits forever.
 */
const NO_SCRIPTS =
  "<!DOCTYPE html><meta http-equiv=\"Content-Security-Policy\" content=\"script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'\">";

export function withoutScripts(html: string): string {
  return NO_SCRIPTS + html.replace(/^\s*<!doctype[^>]*>/i, '');
}

/** Off-screen copy of the quote that html2canvas can read. */
function renderForCapture(html: string): Promise<HTMLIFrameElement> {
  return new Promise((resolve) => {
    const frame = document.createElement('iframe');
    frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${PAGE_WIDTH_PX}px;height:${PAGE_HEIGHT_PX}px;border:0`;
    frame.onload = () => resolve(frame);
    frame.srcdoc = withoutScripts(html);
    document.body.appendChild(frame);
  });
}

/**
 * html2canvas finds where text sits by measuring a tiny picture in the site's own page, where
 * Tailwind shows pictures as blocks: every word would land on the line below it.
 */
async function withInlinePictures<T>(work: () => Promise<T>): Promise<T> {
  const style = document.createElement('style');
  style.textContent =
    'body > div > img[src^="data:image/gif"]{display:inline !important}';
  document.head.appendChild(style);
  try {
    return await work();
  } finally {
    style.remove();
  }
}

/**
 * Two touching cells share one line on screen, but html2canvas draws both: the second one is
 * taken away, so lines in the PDF are not twice as thick.
 */
export function mergeCellLines(doc: Document) {
  const view = doc.defaultView;
  if (!view) return;
  const hasLine = (cell: Element | undefined, side: 'Bottom' | 'Right') =>
    Boolean(cell) && view.getComputedStyle(cell!)[`border${side}Style`] !== 'none';
  doc.querySelectorAll('table').forEach((table) => {
    if (view.getComputedStyle(table).borderCollapse !== 'collapse') return;
    const rows = Array.from(table.rows);
    const double: Array<[HTMLTableCellElement, 'border-top' | 'border-left']> = [];
    rows.forEach((row, rowIndex) => {
      const cells = Array.from(row.cells);
      const above = Array.from(rows[rowIndex - 1]?.cells || []);
      const aligned =
        above.length === cells.length &&
        cells.every((cell, i) => cell.colSpan === above[i]?.colSpan);
      cells.forEach((cell, i) => {
        if (aligned && hasLine(above[i], 'Bottom')) double.push([cell, 'border-top']);
        if (i > 0 && hasLine(cells[i - 1], 'Right')) double.push([cell, 'border-left']);
      });
    });
    for (const [cell, side] of double) cell.style.setProperty(side, 'none', 'important');
  });
}

async function buildPdf(html: string, onFrame: (frame: HTMLIFrameElement) => void) {
  const frame = await renderForCapture(html);
  onFrame(frame);
  const body = frame.contentDocument?.body;
  if (!body) throw new Error('PDF non creato');
  // iPhone refuses canvases above about 16 million pixels and returns a blank image.
  const area = Math.max(1, body.scrollWidth * body.scrollHeight);
  const scale = Math.min(2, Math.sqrt(14_000_000 / area));
  mergeCellLines(body.ownerDocument);
  const canvas = await withInlinePictures(() =>
    html2canvas(body, { scale, useCORS: true })
  );

  const pdf = new jsPDF({ format: 'a4' });
  const width = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const height = (canvas.height * width) / canvas.width;
  // JPEG: the same page as PNG weighs over 10 MB, too much for an email.
  const image = canvas.toDataURL('image/jpeg', 0.92);
  // Long quotes continue on the next pages; a leftover of 2 mm is not worth a page.
  for (let offset = 0; offset === 0 || height - offset > 2; offset += pageHeight) {
    if (offset > 0) pdf.addPage();
    pdf.addImage(image, 'JPEG', 0, -offset, width, height, 'quote');
  }
  return pdf.output('blob');
}

/** The quote as a PDF file; rejects instead of hanging if the browser never answers. */
export async function createQuotePdf(html: string, fileName: string): Promise<File> {
  let frame: HTMLIFrameElement | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const blob = await Promise.race([
      buildPdf(html, (created) => {
        frame = created;
      }),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error('PDF non creato')), TIMEOUT_MS);
      }),
    ]);
    return new File([blob], fileName, { type: 'application/pdf' });
  } finally {
    clearTimeout(timer);
    frame?.remove();
  }
}

export function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Safari reads the file after the click: freeing it at once would cancel the download.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
