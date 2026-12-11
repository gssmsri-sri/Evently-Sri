import { LegalPage } from '../../components/LegalPage';
import { TERMS_SECTIONS } from '../../lib/legal';

/** Terms of use, linked from the footer. */
export default function TermsPage() {
  return <LegalPage id="terms" title="Terms of use" updated="December 2026" sections={TERMS_SECTIONS} />;
}
