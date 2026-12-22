import { getStore } from "@/lib/store";
import { handleApiError } from "@/lib/http";
import { validateRequest, ValidationError } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  try {
    return Response.json(getStore().listRequests());
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ValidationError("Malformed JSON body.");
    }
    const input = validateRequest(body);
    return Response.json(getStore().createRequest(input), { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
