import { type NextRequest } from "next/server";
import { handler } from "../../../../src/server/auth";
import { failure, rate, netKey } from "../../../../src/server/core";
export const runtime = "nodejs",
  dynamic = "force-dynamic";
async function route(
  req: NextRequest,
  ctx: { params: Promise<{ nextauth: string[] }> },
) {
  try {
    if (req.method === "POST") await rate("web-auth:" + netKey(req), 30);
    return await handler()(req, { params: await ctx.params });
  } catch (e) {
    return failure(e, crypto.randomUUID());
  }
}
export { route as GET, route as POST };
