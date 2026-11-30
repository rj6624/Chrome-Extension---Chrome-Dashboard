export const dynamic = "force-dynamic";
export function GET() {
  return Response.json(
    { status: "ok", apiVersion: 1 },
    { headers: { "Cache-Control": "no-store" } },
  );
}
