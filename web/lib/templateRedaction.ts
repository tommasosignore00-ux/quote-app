/**
 * Hides tax codes, VAT numbers, IBANs, emails and phone numbers from a document before
 * it reaches OpenAI. Only visible text is touched: CSS and markup hold numbers too.
 * Each value becomes a label ("[DATO_TELEFONO_1]") that the AI can place, so the contacts
 * on the company's letterhead can be put back afterwards without ever being sent.
 * `keep` lists the company's own data that may be sent as it is.
 */
const TOKEN = /\[DATO_[A-Z]+_\d+\]/g;

// A phone can look like a date ("05.03.2026"): a full date is never hidden.
const NOT_A_DATE = String.raw`(?<!\d[./-])(?!\d{1,2}([./-])(?:0?[1-9]|1[0-2])\1(?:19|20)\d{2}\b)`;

const PATTERNS: Array<[kind: string, pattern: RegExp]> = [
  ['IBAN', /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{2,4}){3,8}\b/g], // uppercase only: otherwise it swallows the next word
  ['CF', /\b[A-Z]{6}\d{2}[A-EHLMPRST]\d{2}[A-Z]\d{3}[A-Z]\b/gi],
  ['PIVA', /\b(?:IT[ ]?)?\d{11}\b/gi],
  ['EMAIL', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g],
  ['TELEFONO', /(?:\+39[\s.-]?|\b)3\d{2}[\s.-]?\d{3}[\s.-]?\d{3,4}\b/g], // mobile
  [
    'TELEFONO', // landline
    new RegExp(
      String.raw`(?:\+39[\s.-]?|\b${NOT_A_DATE})0\d{1,3}[\s./-]?\d{2,4}[\s.-]?\d{2,5}\b`,
      'g'
    ),
  ],
];

const normalize = (value: string) => value.replace(/[\s.\-/]/g, '').toUpperCase();

export type MaskedDocument = {
  text: string;
  /** Label -> original value, to be put back with `restorePersonalData`. */
  values: Map<string, string>;
};

export function maskPersonalData(
  content: string,
  keep: Array<string | null | undefined> = []
): MaskedDocument {
  const kept = new Set(keep.filter(Boolean).map((value) => normalize(String(value))));
  const values = new Map<string, string>();
  const tokens = new Map<string, string>();
  const maskText = (text: string) =>
    PATTERNS.reduce(
      (out, [kind, pattern]) =>
        out.replace(pattern, (match) => {
          const clean = normalize(match);
          if (kept.has(clean) || kept.has(clean.replace(/^IT/, ''))) return match;
          const known = tokens.get(clean);
          if (known) return known;
          const token = `[DATO_${kind}_${tokens.size + 1}]`;
          tokens.set(clean, token);
          values.set(token, match);
          return token;
        }),
      text
    );

  const text = content
    .split(/(<style[\s\S]*?<\/style>|<!--[\s\S]*?-->|<[^>]*>)/i)
    .map((part, index) => {
      if (index % 2 === 0) return maskText(part);
      // The address also hides in links.
      return part.replace(/\b(mailto:|tel:)[^"'\s>]*/gi, (match, scheme: string) =>
        kept.has(normalize(match.slice(scheme.length))) ? match : '#'
      );
    })
    .join('');
  return { text, values };
}

/**
 * Puts the hidden values back where the AI left their labels. Labels of the client's
 * data, or made up by the AI, are dropped: they must not repeat on every quote.
 */
export function restorePersonalData(
  html: string,
  values: Map<string, string>,
  clientTokens: string[] = []
): { html: string; restored: string[] } {
  const restored = new Set<string>();
  const out = html.replace(TOKEN, (token) => {
    const value = clientTokens.includes(token) ? undefined : values.get(token);
    if (!value) return '';
    restored.add(value);
    return value;
  });
  return { html: out, restored: Array.from(restored) };
}
