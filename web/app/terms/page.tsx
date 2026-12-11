import LegalDocument from '@/components/LegalDocument';
import { DEFAULT_TERMS_OF_SERVICE_IT } from '@/lib/legalDocuments';

export default function TermsPage() {
  return <LegalDocument type="terms_of_service" fallback={DEFAULT_TERMS_OF_SERVICE_IT} />;
}
