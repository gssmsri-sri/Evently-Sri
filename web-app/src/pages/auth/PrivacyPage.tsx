import { LegalPage } from '../../components/LegalPage';
import { PRIVACY_SECTIONS } from '../../lib/legal';

/** Privacy notice, linked from sign-in and the footer (PRV-5). */
export default function PrivacyPage() {
  return <LegalPage id="privacy" title="Privacy notice" updated="December 2026" sections={PRIVACY_SECTIONS} />;
}
