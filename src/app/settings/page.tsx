"use client";

import { useState } from "react";
import { Bell, Bot, Building2, Check, ShieldCheck } from "lucide-react";

type CopilotTone = "Friendly & Empathetic" | "Concise & Direct" | "Technical";

export default function SettingsPage() {
  const [workspaceName, setWorkspaceName] = useState("Acme SaaS Team");
  const [supportEmail, setSupportEmail] = useState("support@acmesaas.example");
  const [tone, setTone] = useState<CopilotTone>("Friendly & Empathetic");
  const [confidenceThreshold, setConfidenceThreshold] = useState(85);
  const [citeSources, setCiteSources] = useState(true);
  const [autoEscalateBilling, setAutoEscalateBilling] = useState(true);
  const [slackAlerts, setSlackAlerts] = useState(true);
  const [savedBanner, setSavedBanner] = useState(false);

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2500);
  };

  return (
    <form onSubmit={handleSave} className="max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Workspace &amp; Copilot Settings
          </h2>
          <p className="text-xs text-slate-500">
            Configure how SupportPilot AI responds and escalates customer
            threads (frontend state preview).
          </p>
        </div>

        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700"
        >
          {savedBanner ? (
            <>
              <Check className="h-4 w-4" />
              <span>Preferences Saved</span>
            </>
          ) : (
            <span>Save Changes</span>
          )}
        </button>
      </div>

      {/* Workspace Profile */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <Building2 className="h-4.5 w-4.5 text-indigo-600" />
          <h3 className="text-sm font-semibold text-slate-900">
            Workspace Details
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="workspace-name"
              className="block text-xs font-medium text-slate-700"
            >
              Workspace Name
            </label>
            <input
              id="workspace-name"
              type="text"
              value={workspaceName}
              onChange={(e) => setWorkspaceName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="support-email"
              className="block text-xs font-medium text-slate-700"
            >
              Customer Support Reply-To Email
            </label>
            <input
              id="support-email"
              type="email"
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* AI Copilot Behavior */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-5">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <Bot className="h-4.5 w-4.5 text-indigo-600" />
          <h3 className="text-sm font-semibold text-slate-900">
            AI Copilot Behavior
          </h3>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-700">
            Response Tone
          </label>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {(
              [
                "Friendly & Empathetic",
                "Concise & Direct",
                "Technical",
              ] as CopilotTone[]
            ).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setTone(option)}
                className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-all ${
                  tone === option
                    ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="confidence-slider"
              className="text-xs font-medium text-slate-700"
            >
              Auto-Resolution Confidence Threshold
            </label>
            <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700 tabular-nums">
              {confidenceThreshold}%
            </span>
          </div>
          <input
            id="confidence-slider"
            type="range"
            min={60}
            max={98}
            value={confidenceThreshold}
            onChange={(e) => setConfidenceThreshold(Number(e.target.value))}
            className="w-full accent-indigo-600"
          />
          <p className="text-[11px] text-slate-500">
            Conversations scoring below {confidenceThreshold}% confidence are
            automatically flagged for human review.
          </p>
        </div>

        <div className="space-y-3 pt-1">
          <label className="flex items-center justify-between gap-4 rounded-xl border border-slate-200/80 p-3.5 cursor-pointer hover:bg-slate-50/70">
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Include Knowledge Base Citations
              </p>
              <p className="text-[11px] text-slate-500">
                Show the exact source documents used to generate AI replies.
              </p>
            </div>
            <input
              type="checkbox"
              checked={citeSources}
              onChange={(e) => setCiteSources(e.target.checked)}
              className="h-4 w-4 rounded accent-indigo-600"
            />
          </label>

          <label className="flex items-center justify-between gap-4 rounded-xl border border-slate-200/80 p-3.5 cursor-pointer hover:bg-slate-50/70">
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Auto-Escalate Enterprise &amp; Security Disputes
              </p>
              <p className="text-[11px] text-slate-500">
                Route custom SAML SSO or refund disputes straight to an engineer.
              </p>
            </div>
            <input
              type="checkbox"
              checked={autoEscalateBilling}
              onChange={(e) => setAutoEscalateBilling(e.target.checked)}
              className="h-4 w-4 rounded accent-indigo-600"
            />
          </label>
        </div>
      </section>

      {/* Notifications & Security Note */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Bell className="h-4 w-4 text-indigo-600" />
            <span>Notifications</span>
          </div>
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <span className="text-xs text-slate-600">
              Send Slack alert when a ticket escalates
            </span>
            <input
              type="checkbox"
              checked={slackAlerts}
              onChange={(e) => setSlackAlerts(e.target.checked)}
              className="h-4 w-4 rounded accent-indigo-600"
            />
          </label>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-slate-50 p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>API Keys &amp; Integrations</span>
          </div>
          <p className="text-xs leading-relaxed text-slate-500">
            No API keys or secrets are stored in this frontend prototype. In
            later phases, provider keys will live safely in server-side{" "}
            <code className="rounded bg-white px-1 py-0.5 text-[11px] border border-slate-200">
              .env.local
            </code>{" "}
            variables.
          </p>
        </div>
      </section>
    </form>
  );
}
