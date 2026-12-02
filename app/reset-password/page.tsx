import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/wedding/auth-forms";
import { AuthLayout } from "@/components/wedding/auth-layout";
import {
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/wedding/ui";
import { getCurrentUser } from "@/lib/db/auth";
import { createClient } from "@/lib/db/supabase/server";
import { validInviteToken } from "@/lib/email/password-reset";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function ResetPasswordPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <Suspense
      fallback={
        <AuthLayout
          title="Choose a new password"
          description="Checking your reset link..."
        >
          {null}
        </AuthLayout>
      }
    >
      <ResetPassword searchParams={searchParams} />
    </Suspense>
  );
}

async function ResetPassword({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const rawInvite =
    typeof params.invite === "string" ? params.invite : undefined;
  const invite = validInviteToken(rawInvite);
  const hasLinkError = params.error === "link";

  await connection();
  const db = await createClient();
  const user = await getCurrentUser(db);

  if (hasLinkError || !user) {
    const query = invite ? `?invite=${invite}` : "";
    return (
      <AuthLayout
        title="That reset link didn't work"
        description="Reset links only work once and expire after a while. Request a new one to pick a new password."
      >
        <div className="space-y-3">
          <Link
            href={`/forgot-password${query}`}
            className={`${primaryButtonClass} w-full`}
          >
            Request a new reset link
          </Link>
          <Link
            href={`/login${query}`}
            className={`${secondaryButtonClass} w-full`}
          >
            Back to log in
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Choose a new password"
      description={
        user.email
          ? `Pick a new password for ${user.email}.`
          : "Pick a password of at least 6 characters."
      }
    >
      <ResetPasswordForm invite={invite} />
    </AuthLayout>
  );
}
