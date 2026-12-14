import type {
  Conversation,
  ExamplePrompt,
  KnowledgeDocument,
  OverviewMetric,
} from "@/types/support";

/**
 * Realistic sample data for the SupportPilot frontend prototype.
 * Later, these exports can be replaced with database queries and AI API calls.
 */

export const OVERVIEW_METRICS: OverviewMetric[] = [
  {
    id: "total",
    title: "Total Conversations",
    value: "2,847",
    change: "+14.2%",
    trend: "up",
    description: "Across web chat, email & Slack this month",
  },
  {
    id: "resolved",
    title: "AI Resolved Conversations",
    value: "2,334",
    change: "82.0% rate",
    trend: "up",
    description: "Resolved autonomously without human handoff",
  },
  {
    id: "response_time",
    title: "Average Response Time",
    value: "1.4s",
    change: "-0.6s faster",
    trend: "up",
    description: "Median time to first grounded AI reply",
  },
];

export const SAMPLE_CONVERSATIONS: Conversation[] = [
  {
    id: "conv-1042",
    customerName: "Maya Lin",
    customerEmail: "maya.lin@lumina.io",
    company: "Lumina Analytics",
    avatarInitials: "ML",
    subject: "Seat upgrade prorated billing question",
    preview:
      "Can you explain how prorated charges work when adding 5 seats mid-cycle?",
    status: "ai_resolved",
    channel: "Web Chat",
    responseTime: "1.1s",
    updatedAt: "4 mins ago",
    aiConfidence: 96,
    tags: ["Billing", "Seats"],
    messages: [
      {
        id: "m-1",
        sender: "customer",
        authorName: "Maya Lin",
        content:
          "Hi! We want to add 5 new team seats today, halfway through our monthly billing cycle. How will we be billed?",
        timestamp: "10:12 AM",
      },
      {
        id: "m-2",
        sender: "ai",
        authorName: "SupportPilot AI",
        content:
          "Great question, Maya! When you add seats mid-cycle on the Growth plan, Stripe automatically calculates a prorated charge for the remaining days in your current billing period. Your next monthly invoice will reflect the full seat count going forward.\n\nYou can add seats anytime under **Settings → Billing → Manage Seats**.",
        timestamp: "10:12 AM",
        confidence: 96,
        sources: ["Billing & Proration Policy.pdf", "Workspace Seat Management.md"],
      },
      {
        id: "m-3",
        sender: "customer",
        authorName: "Maya Lin",
        content: "Got it, that makes total sense. Thanks for the quick answer!",
        timestamp: "10:14 AM",
      },
    ],
  },
  {
    id: "conv-1041",
    customerName: "Marcus Vance",
    customerEmail: "mvance@northstarcloud.com",
    company: "Northstar Cloud",
    avatarInitials: "MV",
    subject: "Webhook signature verification failing (401)",
    preview:
      "Our Node.js webhook endpoint keeps returning 401 on invoice.paid events.",
    status: "ai_resolved",
    channel: "Slack",
    responseTime: "1.6s",
    updatedAt: "18 mins ago",
    aiConfidence: 93,
    tags: ["API & SDK", "Webhooks"],
    messages: [
      {
        id: "m-4",
        sender: "customer",
        authorName: "Marcus Vance",
        content:
          "Hey, our Express webhook handler keeps failing signature verification with a 401 error on `invoice.paid` events. Any idea why?",
        timestamp: "9:54 AM",
      },
      {
        id: "m-5",
        sender: "ai",
        authorName: "SupportPilot AI",
        content:
          "This usually happens in Express when `express.json()` parses the request body before the signature check runs. Signature verification requires the **raw unparsed buffer**.\n\nTry mounting `express.raw({ type: 'application/json' })` specifically on your `/webhooks` route before any global JSON middleware.",
        timestamp: "9:54 AM",
        confidence: 93,
        sources: ["Webhook Verification Guide.md", "Node SDK Quickstart.pdf"],
      },
    ],
  },
  {
    id: "conv-1040",
    customerName: "Elena Rostova",
    customerEmail: "elena@fintrack.co",
    company: "FinTrack",
    avatarInitials: "ER",
    subject: "Custom SAML SSO metadata XML upload",
    preview:
      "Need help configuring Okta SAML groups so engineers map to Admin.",
    status: "escalated",
    channel: "Email",
    responseTime: "2.3s",
    updatedAt: "42 mins ago",
    aiConfidence: 68,
    tags: ["Security", "SSO"],
    messages: [
      {
        id: "m-6",
        sender: "customer",
        authorName: "Elena Rostova",
        content:
          "We are migrating our Okta tenant and need custom attribute mapping so two different Okta groups map to Admin vs Editor roles automatically.",
        timestamp: "9:28 AM",
      },
      {
        id: "m-7",
        sender: "ai",
        authorName: "SupportPilot AI",
        content:
          "I found our standard Okta SAML setup guide, which supports single-group role mapping out of the box. Because you requested multi-group conditional role mapping on an Enterprise tenant, I've routed this thread to a Solutions Engineer with your workspace context attached.",
        timestamp: "9:28 AM",
        confidence: 68,
        sources: ["Enterprise SAML SSO Setup.pdf"],
      },
      {
        id: "m-8",
        sender: "agent",
        authorName: "Jordan (Support Eng)",
        content:
          "Hi Elena! Jumping in here — I've enabled multi-group attribute mapping for FinTrack. Could you share the Okta group attribute name you'd like us to bind?",
        timestamp: "9:35 AM",
      },
    ],
  },
  {
    id: "conv-1039",
    customerName: "Devon Brooks",
    customerEmail: "devon@cartflow.dev",
    company: "CartFlow",
    avatarInitials: "DB",
    subject: "CSV export truncated at 10,000 rows",
    preview:
      "Is there a way to export our full Q3 conversation history (>25k rows)?",
    status: "active",
    channel: "Web Chat",
    responseTime: "1.3s",
    updatedAt: "1 hour ago",
    aiConfidence: 89,
    tags: ["Exports", "Analytics"],
    messages: [
      {
        id: "m-9",
        sender: "customer",
        authorName: "Devon Brooks",
        content:
          "When I click Export CSV in Reports, it stops at 10,000 rows. We need all 28,000 conversations from Q3.",
        timestamp: "9:05 AM",
      },
      {
        id: "m-10",
        sender: "ai",
        authorName: "SupportPilot AI",
        content:
          "In-browser CSV exports are capped at 10,000 rows for speed. For larger datasets, you can trigger an asynchronous **Bulk Export Job** under **Reports → Scheduled Exports**, which emails you a zipped CSV within 2 minutes—or use `GET /v1/exports/conversations` with date filters.",
        timestamp: "9:05 AM",
        confidence: 89,
        sources: ["Data Export Limits & Bulk API.md"],
      },
    ],
  },
  {
    id: "conv-1038",
    customerName: "Priya Nair",
    customerEmail: "priya@veloxpay.com",
    company: "VeloxPay",
    avatarInitials: "PN",
    subject: "SOC 2 Type II report request for vendor review",
    preview:
      "Where can our infosec team download your latest SOC 2 Type II PDF?",
    status: "ai_resolved",
    channel: "Email",
    responseTime: "0.9s",
    updatedAt: "2 hours ago",
    aiConfidence: 98,
    tags: ["Security", "Compliance"],
    messages: [
      {
        id: "m-11",
        sender: "customer",
        authorName: "Priya Nair",
        content:
          "Hi team, our security review requires your current SOC 2 Type II attestation and GDPR DPA. Where can we access those?",
        timestamp: "8:10 AM",
      },
      {
        id: "m-12",
        sender: "ai",
        authorName: "SupportPilot AI",
        content:
          "You can request instant access to our latest **SOC 2 Type II report**, penetration test summary, and pre-signed **GDPR DPA** directly from our Trust Center at `trust.supportpilot.example`. Approvals for verified business domains take under 5 minutes.",
        timestamp: "8:10 AM",
        confidence: 98,
        sources: ["Security & Compliance FAQ.pdf"],
      },
    ],
  },
];

export const INITIAL_KNOWLEDGE_DOCS: KnowledgeDocument[] = [
  {
    id: "doc-1",
    title: "Billing & Proration Policy",
    fileName: "billing-proration-policy.pdf",
    fileType: "PDF",
    category: "Billing",
    size: "1.4 MB",
    chunks: 42,
    status: "Indexed",
    updatedAt: "2 hours ago",
    summary:
      "Covers mid-cycle seat upgrades, annual discounts, invoice retries, and refund windows.",
  },
  {
    id: "doc-2",
    title: "Webhook Verification Guide",
    fileName: "webhook-verification-guide.md",
    fileType: "Markdown",
    category: "API & SDK",
    size: "84 KB",
    chunks: 18,
    status: "Indexed",
    updatedAt: "Yesterday",
    summary:
      "Explains HMAC-SHA256 signatures, raw body requirements in Express/Next.js, and replay protection.",
  },
  {
    id: "doc-3",
    title: "Enterprise SAML SSO Setup",
    fileName: "enterprise-saml-sso-setup.pdf",
    fileType: "PDF",
    category: "Security",
    size: "2.1 MB",
    chunks: 64,
    status: "Indexed",
    updatedAt: "3 days ago",
    summary:
      "Step-by-step configuration for Okta, Azure AD, and Google Workspace SAML 2.0 identity providers.",
  },
  {
    id: "doc-4",
    title: "Workspace Onboarding Playbook",
    fileName: "workspace-onboarding-playbook.docx",
    fileType: "DOCX",
    category: "Onboarding",
    size: "620 KB",
    chunks: 29,
    status: "Indexed",
    updatedAt: "5 days ago",
    summary:
      "Checklist for connecting email inboxes, Slack channels, and inviting support agents.",
  },
  {
    id: "doc-5",
    title: "Rate Limits & Troubleshooting Runbook",
    fileName: "rate-limits-troubleshooting.txt",
    fileType: "TXT",
    category: "Troubleshooting",
    size: "48 KB",
    chunks: 14,
    status: "Processing",
    updatedAt: "Just now",
    summary:
      "HTTP 429 retry headers, exponential backoff examples, and common API error codes.",
  },
];

export const EXAMPLE_CUSTOMER_PROMPTS: ExamplePrompt[] = [
  {
    id: "ex-1",
    label: "Prorated Seat Billing",
    category: "Billing",
    message:
      "We added 5 seats halfway through our billing cycle. How does prorated pricing work, and can we get a PDF invoice?",
  },
  {
    id: "ex-2",
    label: "Webhook 401 Error",
    category: "API & SDK",
    message:
      "Our Node.js webhook endpoint is returning a 401 invalid signature error on invoice.paid events. How do we fix this?",
  },
  {
    id: "ex-3",
    label: "SOC 2 & Security Docs",
    category: "Security",
    message:
      "Our procurement team needs your SOC 2 Type II report and GDPR DPA before we upgrade to Enterprise.",
  },
  {
    id: "ex-4",
    label: "Refund & Cancellation",
    category: "Policy",
    message:
      "A customer accidentally renewed their annual plan yesterday and wants a full refund. What is our policy?",
  },
];

export interface SimulatedCopilotReply {
  answer: string;
  confidence: number;
  sources: string[];
}

/**
 * Generates a realistic frontend-only AI Copilot response based on keywords.
 * When backend integration is added later, this function gets replaced by an API call.
 */
export function generateSimulatedCopilotReply(
  prompt: string
): SimulatedCopilotReply {
  const normalized = prompt.toLowerCase();

  if (
    normalized.includes("seat") ||
    normalized.includes("prorat") ||
    normalized.includes("invoice") ||
    normalized.includes("billing")
  ) {
    return {
      answer:
        "Here is a ready-to-send customer response grounded in your billing docs:\n\n" +
        "\"When you add seats mid-cycle, we automatically calculate a prorated charge for only the remaining days in your billing period. Your next regular invoice will include the updated seat count, and PDF invoices are available immediately under **Settings → Billing → Invoice History**.\"",
      confidence: 96,
      sources: ["billing-proration-policy.pdf"],
    };
  }

  if (
    normalized.includes("webhook") ||
    normalized.includes("401") ||
    normalized.includes("signature") ||
    normalized.includes("api")
  ) {
    return {
      answer:
        "I matched this issue to your **Webhook Verification Guide**:\n\n" +
        "A `401 Invalid Signature` error almost always happens when JSON body-parsing middleware runs before signature verification. Make sure the webhook route reads the **raw request buffer** (`express.raw({ type: 'application/json' })` in Express or `await req.text()` in Next.js App Router) before computing the HMAC-SHA256 digest.",
      confidence: 94,
      sources: ["webhook-verification-guide.md", "rate-limits-troubleshooting.txt"],
    };
  }

  if (
    normalized.includes("soc 2") ||
    normalized.includes("gdpr") ||
    normalized.includes("security") ||
    normalized.includes("sso") ||
    normalized.includes("saml")
  ) {
    return {
      answer:
        "Suggested reply for the customer's procurement/security request:\n\n" +
        "\"You can download our current **SOC 2 Type II** attestation, penetration test summary, and countersigned **GDPR DPA** from our Trust Center (`trust.supportpilot.example`). For Okta or Azure AD SAML SSO, our Enterprise setup guide walks through metadata XML import in under 10 minutes.\"",
      confidence: 97,
      sources: ["enterprise-saml-sso-setup.pdf"],
    };
  }

  if (
    normalized.includes("refund") ||
    normalized.includes("cancel") ||
    normalized.includes("annual")
  ) {
    return {
      answer:
        "According to your **Billing & Proration Policy**:\n\n" +
        "Annual renewals requested for cancellation within **14 days** of the renewal charge are eligible for a full refund with zero cancellation fee. You can approve the refund directly in the Billing Console, or escalate if the renewal occurred more than 14 days ago.",
      confidence: 91,
      sources: ["billing-proration-policy.pdf"],
    };
  }

  return {
    answer:
      "I reviewed your uploaded Knowledge Base documents for this inquiry. Here is a draft response you can send or customize:\n\n" +
      "\"Thanks for reaching out! I checked our latest product documentation for your account. Could you share your workspace ID or a quick screenshot of the behavior so I can confirm the exact configuration step for you?\"\n\n" +
      "_Tip: Try one of the example customer questions above or upload a doc on the Knowledge Base page to see grounded citations._",
    confidence: 86,
    sources: ["workspace-onboarding-playbook.docx"],
  };
}
