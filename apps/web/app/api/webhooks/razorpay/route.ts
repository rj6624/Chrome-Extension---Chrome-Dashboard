import { webhook } from "../../../../src/server/billing";
import { bytes, failure } from "../../../../src/server/core";
export const runtime = "nodejs",
  dynamic = "force-dynamic";
export async function POST(req: Request) {
  try {
    await webhook(
      await bytes(req, 256 * 1024),
      req.headers.get("x-razorpay-signature"),
      req.headers.get("x-razorpay-event-id"),
    );
    return Response.json({ received: true });
  } catch (e) {
    return failure(e, crypto.randomUUID());
  }
}
