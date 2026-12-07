import type { Metadata } from "next";
import { one } from "@civiclayer/database";
import { Card, CardContent, CardHeader, CardTitle, PageHeader } from "@civiclayer/ui";
import { formatDate } from "@civiclayer/contracts";
import { requireApplicant } from "@/lib/auth";
import { ProfileForm } from "@/components/portal/profile-form";

export const metadata: Metadata = { title: "Your profile" };
export const dynamic = "force-dynamic";

export default async function PortalProfilePage() {
  const session = await requireApplicant();
  const profile = one<{ phone: string | null; company: string | null; created_at: string }>(
    "SELECT phone, company, created_at FROM applicant_profiles WHERE user_id = ?",
    [session.user.id],
  );

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Your profile" description="Contact details used on applications and correction notices." />
      <Card>
        <CardHeader><CardTitle>Contact information</CardTitle></CardHeader>
        <CardContent>
          <ProfileForm
            name={session.user.name}
            email={session.user.email}
            phone={profile?.phone ?? ""}
            company={profile?.company ?? ""}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Account</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-xs text-ink-muted">
          <p>Signed in as <span className="font-medium text-ink">{session.user.email}</span></p>
          {profile?.created_at ? <p>Applicant profile created {formatDate(profile.created_at)}</p> : null}
          <p>Email verification and notification preferences are managed by the municipality. Contact your permit office to change the email on file.</p>
          <p>Municipality: {session.municipalityName ?? "Not assigned"}</p>
        </CardContent>
      </Card>
    </div>
  );
}
