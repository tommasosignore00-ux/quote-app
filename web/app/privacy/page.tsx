import LegalDocument from '@/components/LegalDocument';
import { DEFAULT_PRIVACY_POLICY_IT } from '@/lib/legalDocuments';

export default function PrivacyPage() {
  return <LegalDocument type="privacy_policy" fallback={DEFAULT_PRIVACY_POLICY_IT} />;
}
