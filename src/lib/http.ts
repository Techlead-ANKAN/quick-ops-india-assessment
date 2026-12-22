import { ValidationError } from "./validation";

export function handleApiError(error: unknown): Response {
  if (error instanceof ValidationError) {
    return Response.json(
      { error: error.message, fieldErrors: error.fieldErrors },
      { status: 400 },
    );
  }
  console.error("QuickOps API error:", error);
  return Response.json(
    { error: "The queue could not be updated or loaded. Please try again." },
    { status: 500 },
  );
}
