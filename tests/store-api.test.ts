import assert from "node:assert/strict";
import { mkdtempSync, rmSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { GET as getAgents } from "../src/app/api/agents/route";
import {
  GET as getRequests,
  POST as createRequest,
} from "../src/app/api/requests/route";
import { POST as runAssignment } from "../src/app/api/assign/route";
import { QueueStore } from "../src/lib/store";
import type {
  AgentCapacity,
  AssignmentSummary,
  RequestRecord,
} from "../src/lib/types";

function post(body: string) {
  return new Request("http://localhost/api/requests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}

test("seed data, HTTP errors, persistence, and idempotent reruns through API handlers", async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "quickops-test-"));
  const filename = path.join(directory, "queue.sqlite");
  const previous = process.env.QUICKOPS_DB_PATH;
  process.env.QUICKOPS_DB_PATH = filename;
  try {
    const initial = (await getRequests().json()) as RequestRecord[];
    assert.equal(initial.length, 9);
    assert.ok(
      initial.every(
        (r) => r.assignedAgentId === null && r.unassignedReason === null,
      ),
    );
    const agents = (await getAgents().json()) as AgentCapacity[];
    assert.deepEqual(
      agents.map((agent) => agent.remainingPoints),
      [4, 5, 3],
    );

    const malformed = await createRequest(post("{broken"));
    assert.equal(malformed.status, 400);
    assert.match((await malformed.json()).error, /JSON/);
    const invalid = await createRequest(
      post(
        JSON.stringify({
          title: "Hi",
          priority: 4,
          skill: "api",
          effortPoints: 2,
        }),
      ),
    );
    assert.equal(invalid.status, 400);
    assert.ok((await invalid.json()).fieldErrors.title);
    assert.equal(new QueueStore(filename).listRequests().length, 9);

    const run = runAssignment();
    assert.equal(run.status, 200);
    const summary = (await run.json()) as AssignmentSummary;
    assert.equal(summary.assignedCount, 6);
    assert.deepEqual(summary.unassignedIds, ["R105", "R106", "R108"]);
    const persisted = new QueueStore(filename).listRequests();
    assert.deepEqual(
      Object.fromEntries(
        persisted.map((r) => [r.id, r.assignedAgentId ?? r.unassignedReason]),
      ),
      {
        R101: "A2",
        R103: "A3",
        R105: "no_matching_skill",
        R102: "A1",
        R106: "no_capacity",
        R107: "A1",
        R108: "no_capacity",
        R104: "A2",
        R109: "A2",
      },
    );
    assert.deepEqual(
      new QueueStore(filename)
        .listAgents()
        .map((agent) => agent.remainingPoints),
      [0, 0, 1],
    );

    const repeated = (await runAssignment().json()) as AssignmentSummary;
    assert.equal(repeated.assignedCount, 0);
    assert.deepEqual(repeated.unassigned, summary.unassigned);
    assert.deepEqual(new QueueStore(filename).listRequests(), persisted);

    const created = await createRequest(
      post(
        JSON.stringify({
          title: "  New UI fix  ",
          priority: 1,
          skill: "ui",
          effortPoints: 1,
          id: "R101",
          assignedAgentId: "A1",
          createdAt: "invalid",
        }),
      ),
    );
    assert.equal(created.status, 201);
    const request = (await created.json()) as RequestRecord;
    assert.notEqual(request.id, "R101");
    assert.ok(Number.isFinite(Date.parse(request.createdAt)));
    assert.equal(request.title, "New UI fix");
    assert.equal(request.assignedAgentId, null);
    assert.equal(request.unassignedReason, null);
    assert.equal(new QueueStore(filename).listRequests().length, 10);
    const third = (await runAssignment().json()) as AssignmentSummary;
    assert.equal(third.assignedCount, 1);
    const final = new QueueStore(filename).listRequests();
    assert.equal(final.find((r) => r.id === request.id)?.assignedAgentId, "A3");
    assert.deepEqual(
      final.filter((r) => r.id !== request.id),
      persisted,
    );
    assert.equal(
      ((await runAssignment().json()) as AssignmentSummary).assignedCount,
      0,
    );
    assert.deepEqual(new QueueStore(filename).listRequests(), final);
  } finally {
    if (previous === undefined) delete process.env.QUICKOPS_DB_PATH;
    else process.env.QUICKOPS_DB_PATH = previous;
    rmSync(filename, { force: true });
    rmdirSync(directory);
  }
});
