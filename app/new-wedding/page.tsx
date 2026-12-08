import { connection } from "next/server";
import { Suspense } from "react";
import { NewWeddingForm } from "@/components/wedding/auth-forms";
import { AuthLayout } from "@/components/wedding/auth-layout";
import { todayIn } from "@/lib/time-zone";
import { viewerTimeZone } from "@/lib/time-zone-server";

export default function NewWeddingPage() {
  return (
    <AuthLayout
      title="Create your wedding"
      description="Next, you'll pick the to-dos that fit your wedding from a list of what most couples plan."
    >
      {/* The static shell has no earliest date; the server still rejects past ones (spec 010). */}
      <Suspense fallback={<NewWeddingForm />}>
        <DatedNewWeddingForm />
      </Suspense>
    </AuthLayout>
  );
}

/** The earliest wedding date the form offers: today, in the viewer's zone. */
async function DatedNewWeddingForm() {
  await connection();
  return <NewWeddingForm today={todayIn(await viewerTimeZone())} />;
}
