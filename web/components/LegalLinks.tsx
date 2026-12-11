import Link from 'next/link';

const LINKS = [
  { href: '/privacy', label: 'Privacy' },
  { href: '/cookie', label: 'Cookie' },
  { href: '/terms', label: 'Termini di servizio' },
];

/** Links between the legal pages, shown at the bottom of each one and in the phone profile. */
export default function LegalLinks() {
  return (
    <nav aria-label="Documenti legali" className="flex flex-wrap justify-center gap-x-6">
      {LINKS.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          className="inline-flex min-h-[48px] items-center text-base font-semibold underline underline-offset-4"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
