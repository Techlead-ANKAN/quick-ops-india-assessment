import assert from "node:assert/strict";
import { test } from "node:test";
import { validateRequest, ValidationError } from "../src/lib/validation";

const valid = {
  title: "Review API",
  priority: 1,
  skill: "api",
  effortPoints: 3,
};

test("accepts boundary values and trims titles", () => {
  assert.deepEqual(
    validateRequest({ ...valid, title: "  API  ", effortPoints: 1 }),
    { ...valid, title: "API", effortPoints: 1 },
  );
  assert.deepEqual(
    validateRequest({
      ...valid,
      title: "x".repeat(120),
      priority: 3,
      skill: "security",
      effortPoints: 5,
    }),
    {
      title: "x".repeat(120),
      priority: 3,
      skill: "security",
      effortPoints: 5,
    },
  );
  assert.equal(
    validateRequest({ ...valid, title: "😀".repeat(120) }).title,
    "😀".repeat(120),
  );
});

test("rejects invalid fields, including numeric strings and fractional effort", () => {
  const cases = [
    ["title", " x "],
    ["title", "x".repeat(121)],
    ["title", 123],
    ["title", "😀😀"],
    ["title", "API\0check"],
    ["priority", 0],
    ["priority", 4],
    ["priority", "1"],
    ["priority", 1.5],
    ["skill", "ops"],
    ["skill", "API"],
    ["skill", null],
    ["effortPoints", 0],
    ["effortPoints", 6],
    ["effortPoints", 1.5],
    ["effortPoints", "2"],
  ] as const;
  for (const [field, value] of cases) {
    assert.throws(
      () => validateRequest({ ...valid, [field]: value }),
      (error) => error instanceof ValidationError && !!error.fieldErrors[field],
    );
  }
});

test("rejects malformed shapes and reports all missing fields", () => {
  for (const body of [null, [], "text", 42]) {
    assert.throws(() => validateRequest(body), ValidationError);
  }
  assert.throws(
    () => validateRequest({}),
    (error) => {
      assert.ok(error instanceof ValidationError);
      assert.deepEqual(Object.keys(error.fieldErrors).sort(), [
        "effortPoints",
        "priority",
        "skill",
        "title",
      ]);
      return true;
    },
  );
});
