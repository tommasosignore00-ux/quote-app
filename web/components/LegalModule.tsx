export type LegalConsent = { privacy: boolean; terms: boolean };

type LegalModuleProps = {
  value: LegalConsent;
  onChange: (value: LegalConsent) => void;
};

const ITEMS = [
  {
    key: 'privacy',
    text: "Ho letto l'",
    href: '/privacy',
    link: 'Informativa sulla Privacy',
  },
  { key: 'terms', text: 'Accetto i ', href: '/terms', link: 'Termini di servizio' },
] as const;

/** The two boxes of the sign-up form. `required` makes the browser stop an empty one. */
export default function LegalModule({ value, onChange }: LegalModuleProps) {
  return (
    <div className="space-y-1">
      {ITEMS.map(({ key, text, href, link }) => (
        <label
          key={key}
          className="flex min-h-[48px] cursor-pointer items-center gap-3 text-base"
        >
          <input
            type="checkbox"
            required
            checked={value[key]}
            onChange={(e) => onChange({ ...value, [key]: e.target.checked })}
            className="h-6 w-6 shrink-0 accent-primary"
          />
          <span>
            {text}
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-primary underline"
            >
              {link}
            </a>
          </span>
        </label>
      ))}
    </div>
  );
}
