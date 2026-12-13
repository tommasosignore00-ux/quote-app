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

import {
  convertToTemplate,
  missingTemplatePlaceholders,
  previewTemplate,
  readTemplateSource,
} from '../../lib/templateConversion';

const LOGO = 'data:image/png;base64,iVBORw0KGgo=';

describe('quote template conversion', () => {
  beforeEach(() => createMock.mockReset());

  it('lists what a template cannot do without', () => {
    expect(missingTemplatePlaceholders('<p>{{clienteName}}</p>')).toEqual([
      'voci del preventivo ({{#items}}…{{/items}}, {{items}} o {{itemsTable}})',
      'totale ({{total}})',
    ]);
    expect(
      missingTemplatePlaceholders(
        '{{clienteName}} <tbody>{{#items}}<tr><td>{{item.description}}</td></tr>{{/items}}</tbody> {{total}}'
      )
    ).toEqual([]);
    expect(
      missingTemplatePlaceholders('{{clienteName}} <tbody>{{items}}</tbody> {{total}}')
    ).toEqual([]);
  });

  it('keeps the logo out of the AI request and puts it back, cleaning the answer', async () => {
    const source = await readTemplateSource({
      buffer: Buffer.from(
        `<html><body><img src="${LOGO}"><script>alert(1)</script><p>Rossi Impianti</p></body></html>`
      ),
      fileName: 'preventivo.html',
    });
    expect(source.content).not.toContain('base64');
    expect(source.content).not.toContain('<script');

    createMock.mockResolvedValue({
      choices: [
        {
          message: {
            content: JSON.stringify({
              html:
                '<html><head><title>x</title></head><body><img src="__TEMPLATE_IMAGE_0__"><img src="logo.png" alt="Logo">' +
                '<p onclick="steal()">{{clienteName}}</p><table><tbody>{{items}}</tbody></table>' +
                '<p>Totale € {{total}}</p><script>bad()</script></body></html>',
              notes: 'Riconosciuti intestazione e tabella.',
            }),
          },
        },
      ],
    });

    const result = await convertToTemplate({ source });
    expect(result.template).toContain(`<img src="${LOGO}" />`);
    expect(result.template).not.toContain('logo.png');
    expect(result.template).not.toMatch(/<script|onclick/);
    expect(result.template).toContain('Totale {{total}}');
    expect(result.template).toContain('<meta name="color-scheme" content="light">');
    expect(result.missing).toEqual([]);

    const preview = previewTemplate(result.template, 'Rossi Impianti');
    expect(preview).toContain('Mario Rossi');
    expect(preview).toMatch(/Totale € 2\.061,40/);
  });

  it('keeps the company phone on the letterhead without sending it to the AI', async () => {
    createMock.mockResolvedValue({
      choices: [
        {
          message: {
            content: JSON.stringify({
              html:
                '<p>Tel. [DATO_TELEFONO_1]</p><p>{{clienteName}} {{clientePhone}}</p>' +
                '<table><tbody>{{items}}</tbody></table>{{total}}',
              clientData: ['[DATO_TELEFONO_2]'],
            }),
          },
        },
      ],
    });
    const first = await convertToTemplate({
      source: {
        kind: 'html',
        content: '<p>Tel. 02 1234567</p><p>Cliente, tel. 02 7654321</p>',
        images: [],
      },
    });
    expect(first.template).toContain('<p>Tel. 02 1234567</p>');
    expect(first.template).not.toContain('7654321');
    expect(first.warnings.join(' ')).toContain('02 1234567');

    // A correction round must not lose it either.
    const second = await convertToTemplate({
      previousTemplate: first.template,
      instructions: 'titolo blu',
    });
    expect(second.template).toContain('<p>Tel. 02 1234567</p>');
    expect(JSON.stringify(createMock.mock.calls)).not.toMatch(/1234567|7654321/);
  });

  it('refuses formats it cannot read', async () => {
    await expect(
      readTemplateSource({ buffer: Buffer.from('x'), fileName: 'preventivo.odt' })
    ).rejects.toThrow(/Word \(\.docx o \.doc\) o HTML/);
  });
});
