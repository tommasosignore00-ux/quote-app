'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { supabase } from '@/lib/supabase';
import { DEFAULT_COUNTRY_CODE } from '@/lib/constants';
import LegalLinks from '@/components/LegalLinks';

type LegalDocumentProps = {
  type: 'privacy_policy' | 'terms_of_service';
  /** Shown when the published version cannot be read. */
  fallback: string;
};

const TEXT_STYLE = [
  '[&_h1]:text-4xl [&_h1]:font-bold [&_h1]:leading-tight',
  '[&_h2]:mt-10 [&_h2]:text-2xl [&_h2]:font-bold',
  '[&_p]:mt-3',
  '[&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-3 [&_ul]:pl-6',
  '[&_a]:break-words [&_a]:font-semibold [&_a]:underline [&_a]:underline-offset-4',
].join(' ');

/** The published version of a legal document, in the same look as the cookie page. */
export default function LegalDocument({ type, fallback }: LegalDocumentProps) {
  const [content, setContent] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('legal_documents')
      .select('content')
      .eq('type', type)
      .eq('country_code', DEFAULT_COUNTRY_CODE)
      .order('effective_date', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) console.error('Error loading legal document:', type, error.code);
        setContent(data?.content || fallback);
      });
  }, [type, fallback]);

  return (
    <div className="min-h-screen bg-mv-paper px-4 py-10 text-lg leading-8 text-mv-ink">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className="inline-flex min-h-[48px] items-center font-bold">
          Mastrovoce
        </Link>
        {content === null ? (
          <p className="mt-4">Carico il testo…</p>
        ) : (
          <div className={`mt-4 ${TEXT_STYLE}`}>
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
          </div>
        )}
        <div className="mt-10 border-t border-mv-line pt-4">
          <LegalLinks />
        </div>
      </div>
    </div>
  );
}
