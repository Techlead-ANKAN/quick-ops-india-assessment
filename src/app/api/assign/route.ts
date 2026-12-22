import { getStore } from "@/lib/store";
import { handleApiError } from "@/lib/http";

export const runtime = "nodejs";

export function POST() {
  try {
    return Response.json(getStore().runAssignment());
  } catch (error) {
    return handleApiError(error);
  }
}
