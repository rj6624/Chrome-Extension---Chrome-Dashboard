import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
const pages: Record<string, { title: string; sections: [string, string][] }> = {
  features: {
    title: "A workspace for your bookmarks",
    sections: [
      [
        "Save from Chrome",
        "Save the current page, a link from its context menu, or selected open tabs. Workspace links support tags, notes, favorites, and project boards.",
      ],
      [
        "Find and reopen",
        "Search local titles, URLs, notes, tags, boards and spaces. Preview a board to open its links together.",
      ],
      [
        "Copy and recover",
        "Browse native Chrome bookmarks with optional permission. Import copies and back up your workspace to a file.",
      ],
    ],
  },
  pricing: {
    title: "US$1 per month",
    sections: [
      [
        "Try the full workspace for 72 hours",
        "The clock starts at first online installation registration. An earlier locally recorded installation time can shorten the window. Verify your email to activate. No card is required.",
      ],
      [
        "Choose when to subscribe",
        "Recurring billing starts only when you authorize checkout. Buying during the trial starts the paid month immediately. The provider sets each monthly period.",
      ],
      [
        "After the trial",
        "Open and export existing links at any time. Subscribe to resume editing, importing and project launch. Cancel renewal from your account.",
      ],
    ],
  },
  faq: {
    title: "Frequently asked questions",
    sections: [
      [
        "When does Chrome show the workspace?",
        "Every regular new tab uses the dashboard. Chrome startup follows your configuration. Restored sessions or custom startup URLs may take precedence. Incognito uses Chrome’s own page.",
      ],
      [
        "Can I work offline?",
        "After activation, trial access ends at the original trial deadline. Paid offline access lasts up to seven days from verification and ends sooner at the paid-through date. Reconnect to verify renewal.",
      ],
      [
        "Where are my bookmarks?",
        "Workspace entries stay in this Chrome profile. Chrome may sync its own native bookmarks. Import creates independent copies.",
      ],
      [
        "What happens on reinstall?",
        "Uninstalling can erase app records. Export a JSON backup first. Reinstalling or linking another profile preserves your account’s original trial deadline.",
      ],
      [
        "Can I cancel?",
        "Cancel renewal through Account. Already-paid coverage runs through the verified period. An account can link up to three profiles.",
      ],
    ],
  },
  support: {
    title: "Help with your workspace",
    sections: [
      [
        "Dashboard missing",
        "Open a regular new tab. Check Chrome’s startup setting and look for another extension controlling New Tab. You can choose which extension to enable.",
      ],
      [
        "Email or verification delayed",
        "Check spam, return to the original linking window after verifying, and use Continue. If the code expired, restart from the extension. In Settings, use Verify now after payment.",
      ],
      [
        "Import or storage errors",
        "Keep the original file. Review the preview and size limits. If a write fails, export a JSON backup, free profile storage, and retry.",
      ],
      [
        "Contact",
        "Support address before launch: [SUPPORT_EMAIL]. Include the error category and request ID. Omit bookmarks, tokens and payment details.",
      ],
    ],
  },
  privacy: {
    title: "Privacy policy draft",
    sections: [
      [
        "Operator",
        "[LEGAL_NAME], [BUSINESS_ADDRESS], [SUPPORT_EMAIL]. The founder must complete these fields before publication.",
      ],
      [
        "Local information",
        "App bookmarks, tags, notes, boards, backups and search remain local. Chrome supplies native bookmarks only after you grant permission. Optional tab access supports selected-tab capture. Optional usage milestones are off by default. If enabled, four coarse action names are associated with the account for up to 90 days. No saved content or search text is sent.",
      ],
      [
        "Account and billing",
        "The website uses email for verified sign-in, session cookies, a random installation ID, license records, payment references and subscription status. MongoDB Atlas stores account records, Vercel serves the site, Resend delivers sign-in email and Razorpay processes payments. The service has no bookmark upload API.",
      ],
      [
        "Retention and requests",
        "Abandoned installation registrations expire after 30 days. Codes and sessions expire separately. Billing record retention, operator jurisdiction and applicable rights require founder review. Request account deletion in Account and erase profile data in Settings.",
      ],
    ],
  },
  terms: {
    title: "Terms of service draft",
    sections: [
      [
        "Provider",
        "[LEGAL_NAME], [BUSINESS_ADDRESS], [JURISDICTION]. These fields and tax presentation require review before launch.",
      ],
      [
        "License",
        "One verified account may use three Chrome profiles. Bookmarks remain in each profile. Trial access lasts up to 72 elapsed hours from installation registration, capped by the earlier local timestamp and original account deadline. Paid use costs US$1 per authorized monthly period.",
      ],
      [
        "Your data",
        "Export a backup before removing Chrome, the extension or the profile. Local recovery snapshots consume browser storage and can be lost with that profile.",
      ],
      [
        "Billing",
        "Authorizing checkout during the trial begins billing immediately. Review the monthly price and cancellation terms at checkout.",
      ],
    ],
  },
  cancellation: {
    title: "Cancellation & refunds draft",
    sections: [
      [
        "Stop renewal",
        "Use Account to cancel at period end. Paid access continues through verified coverage. A pending mandate can be cancelled before payment.",
      ],
      [
        "Refund requests",
        "Contact [SUPPORT_EMAIL] with the invoice reference. Final refund eligibility and statutory terms: [FOUNDER_POLICY_REVIEW]. A refund or dispute pauses the affected payment’s coverage pending review.",
      ],
    ],
  },
  deletion: {
    title: "Delete account or local data",
    sections: [
      [
        "Delete your account",
        "In Account, request deletion. This blocks new checkout, requests cancellation, revokes online sessions for linked profiles and queues a billing-closure review. The operator checks that charging has stopped before erasing identity records.",
      ],
      [
        "Erase local data",
        "Export files you want to keep. In extension Settings, type ERASE to remove the local workspace and its snapshots. Repeat on each browser. Server-side deletion cannot erase an offline profile.",
      ],
      [
        "Financial records",
        "The operator must determine disclosed retention requirements before public release. Deletion status remains visible while requests are processed.",
      ],
    ],
  },
  install: {
    title: "Install the review build",
    sections: [
      [
        "Load the unpacked extension",
        "Extract the review ZIP to a folder. In chrome://extensions, enable Developer mode, choose Load unpacked and select the folder containing manifest.json. Open a regular new tab.",
      ],
      [
        "Activate a configured build",
        "Use Activate workspace and verify your email. A review package built without an API origin and signing public key allows inspection and local recovery. Account activation requires a configured server.",
      ],
      [
        "Before removing the extension",
        "Download a JSON backup from Settings if you have saved app bookmarks.",
      ],
    ],
  },
};
export function generateStaticParams() {
  return Object.keys(pages).map((info) => ({ info }));
}
export async function generateMetadata({
  params,
}: {
  params: Promise<{ info: string }>;
}): Promise<Metadata> {
  return { title: pages[(await params).info]?.title ?? "Page unavailable" };
}
export default async function Info({
  params,
}: {
  params: Promise<{ info: string }>;
}) {
  const p = pages[(await params).info];
  if (!p) notFound();
  return (
    <main className="reading">
      <h1>{p.title}</h1>
      {p.sections.map(([h, b]) => (
        <section key={h}>
          <h2>{h}</h2>
          <p>{b}</p>
        </section>
      ))}
      <Link className="btn" href="/account">
        Open account
      </Link>
    </main>
  );
}
