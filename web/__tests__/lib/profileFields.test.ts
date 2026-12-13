/**
 * @jest-environment node
 */
import fs from 'fs';
import path from 'path';
import { getFiscalConfig, validateIBAN } from '../../lib/fiscal-utils';
import { ACTIVE_COUNTRY_CODES } from '../../lib/constants';

describe('profile page', () => {
  it('saves only fiscal fields that exist in the database', () => {
    const folder = path.join(__dirname, '../../../supabase/migrations');
    const sql = fs
      .readdirSync(folder)
      .map((name) => fs.readFileSync(path.join(folder, name), 'utf8'))
      .join('\n');
    const profileSql = Array.from(
      sql.matchAll(/(?:CREATE|ALTER) TABLE[^;]*?\bprofiles\b[^;]*;/gi),
      (match) => match[0]
    ).join('\n');
    for (const country of ACTIVE_COUNTRY_CODES) {
      for (const { key } of getFiscalConfig(country).fields) {
        expect(profileSql).toMatch(new RegExp(`\\b${key}\\s+(?:TEXT|VARCHAR)`, 'i'));
      }
    }
  });

  it('explains a wrong IBAN in Italian', () => {
    expect(validateIBAN('IT60 X054 2811 1010 0000 0123 456').valid).toBe(true);
    expect(validateIBAN('IT61X0542811101000000123456').error).toBe(
      'IBAN non valido: controlla di averlo scritto bene'
    );
    expect(validateIBAN('IT60X05428').error).toContain('deve avere 27 caratteri');
  });
});
