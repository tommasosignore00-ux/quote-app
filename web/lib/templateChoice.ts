/**
 * The template used for quotes: the company's own as soon as there is one, then whatever was
 * picked last on this device. Uploading a new one makes it the chosen one again, also on
 * another device, because the choice remembers which template it was made with.
 */
export type TemplateChoice = 'classic' | 'minimal' | 'professional' | 'custom';

const CHOICES: TemplateChoice[] = ['classic', 'minimal', 'professional', 'custom'];
const keyFor = (userId: string) => `mastrovoce:template:${userId}`;

function fingerprint(html: string): string {
  let hash = 0;
  for (let i = 0; i < html.length; i++) hash = (hash * 31 + html.charCodeAt(i)) | 0;
  return `${html.length}:${hash}`;
}

export function rememberTemplate(
  userId: string,
  choice: TemplateChoice,
  customTemplate?: string | null
) {
  try {
    window.localStorage.setItem(
      keyFor(userId),
      JSON.stringify({ choice, made: fingerprint(customTemplate || '') })
    );
  } catch {
    // Storage unavailable: the default is used next time.
  }
}

export function preferredTemplate(
  userId: string,
  customTemplate?: string | null
): TemplateChoice {
  const standard = customTemplate ? 'custom' : 'classic';
  try {
    const saved = JSON.parse(window.localStorage.getItem(keyFor(userId)) || '{}');
    if (!CHOICES.includes(saved.choice)) return standard;
    if (saved.made !== fingerprint(customTemplate || '')) return standard;
    return saved.choice;
  } catch {
    return standard;
  }
}
