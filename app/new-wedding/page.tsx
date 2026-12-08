import { NewWeddingForm } from "@/components/wedding/auth-forms";
import { AuthLayout } from "@/components/wedding/auth-layout";
import { todayIn } from "@/lib/time-zone";
import { viewerTimeZone } from "@/lib/time-zone-server";

export default async function NewWeddingPage() {
  // The earliest wedding date the form offers: today, in the viewer's zone (spec 010).
  const today = todayIn(await viewerTimeZone());
  return (
    <AuthLayout
      title="Create your wedding"
      description="Next, you'll pick the to-dos that fit your wedding from a list of what most couples plan."
    >
      <NewWeddingForm today={today} />
    </AuthLayout>
  );
}
