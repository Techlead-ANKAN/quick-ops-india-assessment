import { getStore } from "@/lib/store";
import { handleApiError } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  try {
    return Response.json(getStore().listAgents());
  } catch (error) {
    return handleApiError(error);
  }
}
