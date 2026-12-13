import { maskPersonalData, restorePersonalData } from '../../lib/templateRedaction';

describe('personal data in templates', () => {
  it.each([
    ['codice fiscale', 'CF RSSMRA85T10A562S fine'],
    ['partita IVA', 'P.IVA 01234567890 fine'],
    ['IBAN', 'IT60 X054 2811 1010 0000 0123 456 fine'],
    ['email', 'scrivi a mario.rossi@example.com fine'],
    ['cellulare', 'tel. 333 123 4567 fine'],
    ['fisso', 'tel. 02 1234 5678 fine'],
  ])('removes a %s', (_label, text) => {
    const { text: out, values } = maskPersonalData(text);
    expect(out).toMatch(/\[DATO_[A-Z]+_1\]/);
    expect(out).toMatch(/fine$/);
    expect(out).not.toMatch(/\d{3}|@/);
    expect(restorePersonalData(out, values).html).toBe(text);
  });

  it('leaves amounts, measures and CSS alone', () => {
    const html =
      '<style>.a{width:333 123 4567}</style><p>Tubo 12x1000 € 1.930,00 IVA 22%</p>';
    expect(maskPersonalData(html).text).toBe(html);
  });

  it('keeps the data of the company and cleans links', () => {
    const { text: out } = maskPersonalData(
      '<a href="mailto:x@y.it">P.IVA IT01234567890</a><a href="mailto:ok@az.it">a</a>',
      ['01234567890', 'ok@az.it']
    );
    expect(out).toContain('IT01234567890');
    expect(out).toContain('mailto:ok@az.it');
    expect(out).toContain('href="#"');
  });

  it.each(['12/01/2027', '05.03.2026', '01-02-2026', '3/04/2026'])(
    'does not take the date %s for a phone number',
    (date) => {
      expect(maskPersonalData(`Valido fino a ${date}`).text).toBe(
        `Valido fino a ${date}`
      );
    }
  );

  it('puts back the company contacts and drops the client ones', () => {
    const { text, values } = maskPersonalData('Tel. 02 1234567 - cliente 02 7654321');
    expect(text).toBe('Tel. [DATO_TELEFONO_1] - cliente [DATO_TELEFONO_2]');
    const out = restorePersonalData(`${text} [DATO_EMAIL_9]`, values, [
      '[DATO_TELEFONO_2]',
    ]);
    expect(out.html).toBe('Tel. 02 1234567 - cliente  ');
    expect(out.restored).toEqual(['02 1234567']);
  });
});
