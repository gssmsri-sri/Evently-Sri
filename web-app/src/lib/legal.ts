/**
 * Generic privacy notice and terms. These are placeholders written for the app, not legal advice.
 * Before launch, replace the text (and the bracketed details) with wording reviewed by counsel.
 */

export interface LegalSection {
  heading: string;
  paragraphs: string[];
}

const env = import.meta.env as Record<string, string | undefined>;

/** Set these in the Vercel project's environment variables (and .env.local). See .env.example. */
export const COMPANY_NAME = env.VITE_LEGAL_OPERATOR || 'Event Workspace';
export const CONTACT_EMAIL = env.VITE_CONTACT_EMAIL || '[contact email address]';
export const JURISDICTION = env.VITE_LEGAL_JURISDICTION || '[jurisdiction]';
/** Set VITE_LEGAL_REVIEWED=true once counsel has approved the text; the draft note then disappears. */
export const LEGAL_REVIEWED = env.VITE_LEGAL_REVIEWED === 'true';

export const LEGAL_DRAFT_NOTE = LEGAL_REVIEWED ? '' : 'This is a generic draft and will be replaced with reviewed text.';

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    heading: 'What we collect',
    paragraphs: [
      'Account details: your name, and the email address or phone number you sign in with.',
      'Event content you add: events, tasks, chat messages, photos, files and RSVP replies.',
      'Guest numbers, when an event asks for them: how many adults and kids (under 12) are coming with you, or how many people you are bringing. We store only the numbers, not the names or ages of the people you bring.',
      'Basic technical information needed to run the service, such as sign-in and error records. The app stores your sign-in session in your browser. We do not use advertising or tracking cookies.',
    ],
  },
  {
    heading: 'How we use it',
    paragraphs: [
      'We use your information to provide the service, send the emails and notifications you turn on, keep your account secure, and fix problems.',
      'We do not sell your personal information.',
    ],
  },
  {
    heading: 'Who can see it',
    paragraphs: [
      'People in an event can see what the event shares with them. Organisers choose whether the guest list is visible to guests.',
      'The organisers of an event can see the guest numbers each person gave. Other guests may see the total number of people expected.',
      'When you upload a photo, we remove location (GPS) data from it before storing it.',
    ],
  },
  {
    heading: 'Service providers',
    paragraphs: [
      'We use trusted providers: Vercel (hosting), Supabase (database, sign-in and file storage, in the India region), and Resend (email delivery). OpenStreetMap receives the place name you type when you search for a venue. They may process your information only to provide their service to us.',
      COMPANY_NAME + ' is run by the operator named on this page. Questions about this notice go to ' + CONTACT_EMAIL + '.',
    ],
  },
  {
    heading: 'How long we keep it',
    paragraphs: [
      'We keep your information while your account or event is active. When you delete an event or your account, we remove the data after a short recovery period (30 days for events), except where the law requires us to keep it. Details of people you invited, who never create an account, are removed when the event is purged.',
    ],
  },
  {
    heading: 'Your choices',
    paragraphs: [
      'You can edit your profile, choose which emails you receive, leave an event, and ask us to delete your account. To make a request, email ' + CONTACT_EMAIL + '. We reply within 30 days.',
    ],
  },
  {
    heading: 'Security',
    paragraphs: [
      'We use access controls, encryption in transit and limited staff access. No service is completely secure, so please use a strong sign-in method.',
    ],
  },
  {
    heading: 'Children',
    paragraphs: ['The service is not intended for children under 13, and we do not knowingly collect their information.'],
  },
  {
    heading: 'Changes to this notice',
    paragraphs: ['We will post changes on this page and, where the change is significant, tell you in the app before it takes effect.'],
  },
];

export const TERMS_SECTIONS: LegalSection[] = [
  {
    heading: 'Using the service',
    paragraphs: [
      'By signing in or using Event Workspace, you agree to these terms and to the privacy notice. If you do not agree, do not use the service.',
    ],
  },
  {
    heading: 'Your account',
    paragraphs: [
      'You are responsible for activity on your account and for keeping your sign-in details safe. Tell us promptly if you think someone else has access to it.',
    ],
  },
  {
    heading: 'Your content',
    paragraphs: [
      'You keep the rights to the content you add. You give us permission to store and show it to the people you share it with, only as needed to run the service.',
      'Make sure you have the right to share any photo, file or personal detail you upload, including details about other people.',
    ],
  },
  {
    heading: 'Acceptable use',
    paragraphs: [
      'Do not use the service to break the law, harass people, send spam or invitations you are not entitled to send, share content you do not have rights to, or attempt to access other people’s data or disrupt the service.',
    ],
  },
  {
    heading: 'Events and guests',
    paragraphs: [
      'Event organisers are responsible for the events they run, including invitations, guest lists, payments and venues. Event Workspace is a tool for planning and does not guarantee any event takes place.',
    ],
  },
  {
    heading: 'Availability',
    paragraphs: ['We work to keep the service available, but it may be interrupted for maintenance or because of factors outside our control.'],
  },
  {
    heading: 'Ending the service',
    paragraphs: ['You can stop using the service and delete your account at any time. We may suspend or end access if these terms are broken.'],
  },
  {
    heading: 'Disclaimers and liability',
    paragraphs: [
      'The service is provided “as is”. To the extent the law allows, we are not liable for indirect or consequential losses, and our total liability is limited to what you paid us in the preceding 12 months, or a fixed amount set by counsel where no payment was made.',
    ],
  },
  {
    heading: 'Governing law',
    paragraphs: ['These terms are governed by the laws of ' + JURISDICTION + ', and the courts of ' + JURISDICTION + ' have jurisdiction over disputes.'],
  },
  {
    heading: 'Changes to these terms',
    paragraphs: ['We may update these terms. We will tell you in the app before significant changes take effect. Continued use means you accept the changes.'],
  },
];
