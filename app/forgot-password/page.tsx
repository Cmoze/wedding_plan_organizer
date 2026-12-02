import { Suspense } from "react";
import { ForgotPasswordForm } from "@/components/wedding/auth-forms";
import { inviteFromSearch } from "@/components/wedding/auth-invite";
import { AuthLayout } from "@/components/wedding/auth-layout";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <AuthLayout
      title="Reset your password"
      description="Enter your email and we'll send you a link to pick a new password."
    >
      <Suspense fallback={<ForgotPasswordForm />}>
        <InviteForgotPassword searchParams={searchParams} />
      </Suspense>
    </AuthLayout>
  );
}

async function InviteForgotPassword({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { invite, email } = await inviteFromSearch(searchParams);
  return <ForgotPasswordForm invite={invite} email={email} />;
}
