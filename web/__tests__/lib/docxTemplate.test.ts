/**
 * @jest-environment node
 */
jest.mock('../../lib/supabase-server', () => ({ supabaseAdmin: {} }));
const createMock = jest.fn();
jest.mock('../../lib/openaiServer', () => ({
  openai: {
    chat: { completions: { create: (...args: unknown[]) => createMock(...args) } },
  },
}));

import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import { describeLayout, readDocxLayout, renderLayout } from '../../lib/docxLayout';
import { applyMapping } from '../../lib/docxMapping';
import { sanitizeTemplateMarkup } from '../../lib/QuoteTemplate';
import {
  convertToTemplate,
  previewTemplate,
  readTemplateSource,
} from '../../lib/templateConversion';

const FIXTURE = path.join(__dirname, '../fixtures/preventivo-edile-intestazione.docx');

const p = (text: string) => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`;
const row = (...cells: string[]) =>
  `<w:tr>${cells.map((text) => `<w:tc>${p(text)}</w:tc>`).join('')}</w:tr>`;
async function wordFile(body: string): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    'word/document.xml',
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

/** An empty quote: s1 DATA, s3-s6 headings, s7-s14 empty rows, then the totals. */
const emptyQuote = () =>
  wordFile(
    p('DATA') +
      p('') +
      `<w:tbl><w:tblGrid><w:gridCol w:w="6000"/><w:gridCol w:w="1000"/><w:gridCol w:w="1500"/><w:gridCol w:w="1500"/></w:tblGrid>${row('DESCRIZIONE', 'ORE', 'TARIFFA', 'TOTALE')}${row('', '', '', '0,00')}${row('', '', '', '0,00')}</w:tbl>` +
      `<w:tbl>${row('SUBTOTALE', '0,00')}${row('SCONTO', '0,00')}${row('TOTALE', '0,00')}</w:tbl>`
  );
const same = (text: string) => text;
const rowIds = (text: string) =>
  Array.from(text.matchAll(/<tr id="(\w+)"/g), (m) => m[1]!);

describe('Word quote copied as it is', () => {
  beforeEach(() => createMock.mockReset());

  it('keeps letterhead, logo, colours and column headings of the file', async () => {
    const html = renderLayout(await readDocxLayout(fs.readFileSync(FIXTURE)));
    expect(html).toContain('EDILCASA MORETTI SRL');
    expect(html).toContain('data:image/');
    expect(html).toContain('#7c2d12');
    expect(html.indexOf('Via Po 4')).toBeGreaterThan(html.indexOf('Totale 2.534,40'));
  });

  it('fills the items from the headings when the AI gives only the row', async () => {
    const layout = await readDocxLayout(await emptyQuote());
    const [, first] = rowIds(describeLayout(layout));
    const html = applyMapping(layout, { rigaVoci: first }, same)!;
    const items = /\{\{#items\}\}([\s\S]*?)\{\{\/items\}\}/.exec(html)![1]!;
    for (const field of ['description', 'quantity', 'price', 'total']) {
      expect(items).toContain(`{{item.${field}}}`);
    }
    expect(html).toContain('{{date}}');
    expect(html).toContain('{{subtotal}}');
    expect(html).toContain('{{total}}');
    expect(html).not.toContain('0,00');
    expect(html).not.toContain('SCONTO');
    expect(html).toContain('width:60%');
  });

  it('does not let the AI change headings and labels', async () => {
    const layout = await readDocxLayout(await emptyQuote());
    const text = describeLayout(layout);
    const [heading] = rowIds(text);
    const id = (label: string) => new RegExp(`\\[(s\\d+)\\]${label}`).exec(text)![1]!;
    const html = applyMapping(
      layout,
      {
        rigaVoci: heading,
        campi: {
          [id('DESCRIZIONE')]: '{{item.description}}',
          [id('SUBTOTALE')]: 'Imponibile',
          [id('DATA')]: '{{date}}',
        },
        togli: [id('ORE'), id('TOTALE')],
      },
      same
    )!;
    for (const label of [
      'DATA',
      'DESCRIZIONE',
      'ORE',
      'TARIFFA',
      'SUBTOTALE',
      'TOTALE',
    ]) {
      expect(html).toContain(`>${label}<`);
    }
    expect(html).not.toContain('Imponibile');
  });

  it('converts a filled-in quote without sending contacts to the AI', async () => {
    const source = await readTemplateSource({
      buffer: fs.readFileSync(FIXTURE),
      fileName: 'preventivo.docx',
    });
    const text = describeLayout(source.layout!);
    const rows = rowIds(text);
    const id = (start: string) => new RegExp(`\\[(s\\d+)\\]${start}`).exec(text)![1]!;
    createMock.mockResolvedValue({
      choices: [
        {
          message: {
            content: JSON.stringify({
              campi: {
                [id('Preventivo n')]: 'Preventivo n. {{revision}} del {{date}}',
                [id('Spett')]: 'Spett.le {{clienteName}}',
                [id('Oggetto')]: 'Oggetto: {{lavoroTitle}}',
                [id('Imponibile')]: 'Imponibile {{subtotal}}',
                [id('IVA 10')]: 'IVA {{vatPercent}} {{taxes}}',
                [id('Totale 2')]: 'Totale {{total}}',
              },
              rigaVoci: rows[1],
              righeEsempio: rows.slice(2),
              sourceClientName: 'Bruno Gialli',
            }),
          },
        },
      ],
    });
    const result = await convertToTemplate({ source });
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(createMock.mock.calls)).not.toMatch(
      /011 000000|GLLBRN70A01L219X|IT60X0542811101000000123456/
    );
    expect(result.missing).toEqual([]);
    expect(result.clientNameLeft).toBe(false);
    expect(result.template).toContain('tel. 011 000000');
    expect(result.template).not.toMatch(/Gialli|576,00|2\.534,40/);
    const preview = previewTemplate(result.template);
    expect(preview).toContain('Rifacimento impianto idrico');
    expect(preview).toContain('a corpo');
    expect(preview).toContain('Totale € 2.061,40');
  });

  it('changes only the requested piece in a correction', async () => {
    createMock.mockResolvedValue({
      choices: [
        {
          message: {
            content: JSON.stringify({ edits: [{ find: '<p>GRAZIE</p>', replace: '' }] }),
          },
        },
      ],
    });
    const { template } = await convertToTemplate({
      previousTemplate: '<p>Tel. 02 1234567</p><p>GRAZIE</p>{{total}}',
      instructions: 'togli GRAZIE',
    });
    expect(template).toContain('<p>Tel. 02 1234567</p>{{total}}');
  });

  it('puts a pinned footer after the items instead of over them', () => {
    const clean = sanitizeTemplateMarkup(
      '<style>footer{position:fixed;bottom:0}.logo{position:absolute;top:0}</style><p style="position: absolute; bottom: 0">x</p>'
    );
    expect(clean).not.toMatch(/fixed|absolute; bottom/);
    expect(clean).toContain('.logo{position:absolute;top:0}');
  });
});
