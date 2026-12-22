import {
  PRIORITIES,
  SKILLS,
  type CreateRequestInput,
  type Priority,
  type Skill,
} from "./types";

export type FieldErrors = Partial<Record<keyof CreateRequestInput, string>>;

export class ValidationError extends Error {
  constructor(
    message: string,
    public readonly fieldErrors: FieldErrors = {},
  ) {
    super(message);
    this.name = "ValidationError";
  }
}

export function validateRequest(body: unknown): CreateRequestInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new ValidationError("Request body must be a JSON object.");
  }

  const input = body as Record<string, unknown>;
  const { priority, skill, effortPoints } = input;
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const fieldErrors: FieldErrors = {};

  const titleLength = [...title].length;
  if (title.includes("\0")) {
    fieldErrors.title = "A title cannot contain a null character.";
  } else if (titleLength < 3 || titleLength > 120) {
    fieldErrors.title = "Enter a title between 3 and 120 characters.";
  }
  if (!PRIORITIES.includes(priority as Priority)) {
    fieldErrors.priority = "Choose priority 1, 2, or 3.";
  }
  if (!SKILLS.includes(skill as Skill)) {
    fieldErrors.skill = "Choose api, ui, data, or security.";
  }
  if (
    typeof effortPoints !== "number" ||
    !Number.isInteger(effortPoints) ||
    effortPoints < 1 ||
    effortPoints > 5
  ) {
    fieldErrors.effortPoints = "Enter a whole number between 1 and 5.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    throw new ValidationError(
      "Please correct the highlighted fields.",
      fieldErrors,
    );
  }

  return {
    title,
    priority: priority as Priority,
    skill: skill as Skill,
    effortPoints: effortPoints as number,
  };
}
