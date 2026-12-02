import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthLayout } from "@/components/wedding/auth-layout";
import { weddingTitle } from "@/components/wedding/format";
import { primaryButtonClass } from "@/components/wedding/ui";
import { createAdminClient } from "@/lib/db/supabase/admin";
import {
  unsubscribeSecret,
  verifyUnsubscribeToken,
} from "@/lib/email/notifications";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function UnsubscribePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <Suspense
      fallback={
        <AuthLayout
          title="Updating your email preferences..."
          description="One moment."
        >
          {null}
        </AuthLayout>
      }
    >
      <Unsubscribe searchParams={searchParams} />
    </Suspense>
  );
}

async function Unsubscribe({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : null;
  const secret = unsubscribeSecret();
  const parsed = secret ? verifyUnsubscribeToken(token, secret) : null;

  if (!parsed) {
    return (
      <AuthLayout
        title="This unsubscribe link doesn't work"
        description="It may have been copied wrong. You can change your email notifications anytime on the Team page."
      >
        <Link href="/" className={`${primaryButtonClass} w-full`}>
          Open Together
        </Link>
      </AuthLayout>
    );
  }

  const admin = createAdminClient();
  const [{ data: member }, { data: wedding }] = await Promise.all([
    admin
      .from("members")
      .update({ email_notifications: false })
      .eq("id", parsed.memberId)
      .eq("wedding_id", parsed.weddingId)
      .select("id")
      .maybeSingle(),
    admin
      .from("weddings")
      .select("partner1_name, partner2_name")
      .eq("id", parsed.weddingId)
      .maybeSingle(),
  ]);

  if (!member) {
    return (
      <AuthLayout
        title="This membership is no longer active"
        description="You won't get any more emails from this wedding."
      >
        <Link href="/" className={`${primaryButtonClass} w-full`}>
          Open Together
        </Link>
      </AuthLayout>
    );
  }

  const label = wedding ? weddingTitle(wedding) : "this wedding";
  return (
    <AuthLayout
      title="Email notifications are off"
      description={`You won't get to-do reminders or weekly summaries for ${label} anymore. You can turn them back on anytime on the Team page.`}
    >
      <Link href="/?section=team" className={`${primaryButtonClass} w-full`}>
        Open Together
      </Link>
    </AuthLayout>
  );
}
