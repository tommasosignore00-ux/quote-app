/* ================= DA RIEMPIRE PRIMA DI PUBBLICARE =================
 * Who runs Mastrovoce: used by the landing footer and the cookie page.
 * Empty values are never shown to visitors.
 */
/** [EMAIL ASSISTENZA]: address on the Mastrovoce domain. Until set, the current one is shown. */
const SUPPORT_EMAIL = '';
const CURRENT_SUPPORT_EMAIL = 'quote.app.support@gmail.com';
/** [RAGIONE SOCIALE], [PARTITA IVA] and [SEDE]. */
export const COMPANY_LEGAL_NAME = 'Tommaso Signore';
export const COMPANY_VAT_NUMBER = '';
export const COMPANY_ADDRESS = '';
/* =================================================================== */

export const supportEmail = SUPPORT_EMAIL || CURRENT_SUPPORT_EMAIL;

export const companyLine = [
  COMPANY_LEGAL_NAME,
  COMPANY_ADDRESS,
  COMPANY_VAT_NUMBER ? `P.IVA ${COMPANY_VAT_NUMBER}` : '',
]
  .filter(Boolean)
  .join(' · ');
