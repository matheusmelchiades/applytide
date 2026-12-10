import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NewAgentForm } from "@/components/agents/new-agent-form";
import { PageHeader } from "@/components/ui/bits";
import { PageSkeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { getProfileBasics } from "@/lib/data/profile";
import { getWorkspace } from "@/lib/data/users";
import { getDict } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/types";
import { mcpUrl } from "@/lib/mcp-url";
import { ProfileBasicsForm } from "./profile-basics-form";

export const metadata: Metadata = { title: "Welcome" };

export default function WelcomePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Welcome />
    </Suspense>
  );
}

async function Welcome() {
  const user = await requireUser();
  const { t } = await getDict();
  const [workspace, basics, url] = await Promise.all([getWorkspace(user.uid), getProfileBasics(user.uid), mcpUrl()]);
  const w = t.welcome;
  const a = t.actions;
  // Prefill from the Google account until the profile has its own values.
  const initial = { ...basics, name: basics.name || user.name || "", email: basics.email || user.email };

  return (
    <>
      <PageHeader label={w.label} title={w.title} lead={w.lead} />
      <ol className="welcome-steps">
        <li className="card" aria-labelledby="step-profile">
          <div className="step-head">
            <span className="lbl muted">{fmt(w.step, { n: 1 })}</span>
            {workspace.hasProfile && <span className="chip outline">✓ {w.done}</span>}
          </div>
          <div>
            <h2 id="step-profile" className="display" style={{ margin: 0, fontSize: 20 }}>
              {w.profileTitle}
            </h2>
            <p className="muted" style={{ margin: "6px 0 0", fontSize: 14, lineHeight: 1.5 }}>
              {w.profileLead}
            </p>
          </div>
          <ProfileBasicsForm
            initial={initial}
            t={{ ...w, saving: a.saving, invalid: a.invalid, notFound: a.notFound, failed: a.failed }}
          />
        </li>
        <li className="card" aria-labelledby="step-agent">
          <div className="step-head">
            <span className="lbl muted">{fmt(w.step, { n: 2 })}</span>
            {workspace.agents > 0 && <span className="chip outline">✓ {fmt(w.agentReady, { n: workspace.agents })}</span>}
          </div>
          <div>
            <h2 id="step-agent" className="display" style={{ margin: 0, fontSize: 20 }}>
              {w.agentTitle}
            </h2>
            <p className="muted" style={{ margin: "6px 0 0", fontSize: 14, lineHeight: 1.5 }}>
              {w.agentLead}
            </p>
          </div>
          <NewAgentForm mcpUrl={url} t={{ ...w, copyFailed: t.runs.copyFailed, invalid: a.invalid, failed: a.failed }} />
        </li>
      </ol>
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <Link href="/" className="btn">
          {workspace.hasProfile && workspace.agents > 0 ? w.goInbox : w.skip}
        </Link>
      </div>
    </>
  );
}
