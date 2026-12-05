import { z } from "zod";
import { draftEmailReply } from "@/lib/ai/email-draft";
import { isAiConfigured } from "@/lib/ai/client";
import { aiErrorResponse, checkAiAccess, jsonError } from "@/lib/ai/http";
import { getCurrentUser } from "@/lib/db/auth";
import { getEmail, getEmailThread } from "@/lib/db/emails";
import { createClient } from "@/lib/db/supabase/server";

const Body = z.object({ emailId: z.guid() });

/**
 * POST { emailId } → { reply }
 * Generates reply text for one wedding thread. It never saves, sends, or applies actions.
 */
export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return jsonError(400, "Send { emailId }");

  const db = await createClient();
  if (!(await getCurrentUser(db))) return jsonError(401, "Please log in");

  const email = await getEmail(db, body.data.emailId).catch(() => null);
  if (!email) return jsonError(404, "Email not found");

  const denied = await checkAiAccess(db, email.wedding_id, {
    editorsOnly: true,
  });
  if (denied) return denied;
  if (!isAiConfigured())
    return jsonError(503, "Piper isn't set up yet", "unavailable");

  try {
    const thread = await getEmailThread(db, email.wedding_id, email);
    const received = thread.filter(
      (message) => message.direction === "received",
    );
    if (received.length === 0)
      return jsonError(400, "This thread has no received email to reply to");

    const reply = await draftEmailReply(received);
    if (!reply)
      return jsonError(502, "Piper couldn't draft a reply.", "bad_output");
    return Response.json({ reply });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
