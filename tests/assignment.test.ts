import assert from "node:assert/strict";
import { test } from "node:test";
import { assignRequests } from "../src/lib/assignment";
import type { Agent, RequestRecord } from "../src/lib/types";

function request(
  id: string,
  overrides: Partial<RequestRecord> = {},
): RequestRecord {
  return {
    id,
    title: `Request ${id}`,
    priority: 2,
    createdAt: "2026-11-10T09:00:00Z",
    skill: "api",
    effortPoints: 1,
    assignedAgentId: null,
    unassignedReason: null,
    ...overrides,
  };
}

const agents: Agent[] = [
  { id: "A1", name: "Anika", skills: ["api", "ui"], capacityPoints: 4 },
  { id: "A2", name: "Dev", skills: ["api", "data"], capacityPoints: 5 },
  { id: "A3", name: "Mira", skills: ["ui", "data"], capacityPoints: 3 },
];

test("distinguishes missing skills from insufficient capacity", () => {
  const result = assignRequests(agents, [
    request("R1", { skill: "security" }),
    request("R2", { skill: "ui", effortPoints: 5 }),
  ]);
  assert.equal(result.summary.assignedCount, 0);
  assert.deepEqual(result.summary.unassigned, [
    { id: "R1", reason: "no_matching_skill" },
    { id: "R2", reason: "no_capacity" },
  ]);
  assert.deepEqual(result.summary.unassignedIds, ["R1", "R2"]);
  assert.ok(result.requests.every((r) => r.assignedAgentId === null));
});

test("picks the most remaining capacity after assignment, then the lowest agent ID", () => {
  const result = assignRequests([...agents].reverse(), [
    request("R1"),
    request("R2"),
  ]);
  assert.equal(result.requests[0].assignedAgentId, "A2");
  // Both A1 and A2 now have four points left; A1 wins the tie.
  assert.equal(result.requests[1].assignedAgentId, "A1");
});

test("capacity is shared across skills and includes existing assignments", () => {
  const result = assignRequests(agents, [
    request("existing", {
      skill: "api",
      effortPoints: 4,
      assignedAgentId: "A2",
    }),
    request("R1", { skill: "data", effortPoints: 3 }),
    request("R2", { skill: "data", effortPoints: 2 }),
    request("R3", { skill: "api", effortPoints: 1 }),
  ]);
  assert.equal(result.requests[0].assignedAgentId, "A2");
  assert.equal(result.requests[1].assignedAgentId, "A3");
  assert.equal(result.requests[2].unassignedReason, "no_capacity");
  assert.equal(result.requests[3].assignedAgentId, "A1");
  assert.equal(result.summary.assignedCount, 2);
});

test("processes priority before timestamp, then uses ascending request ID for equal timestamps", () => {
  const agent: Agent = {
    id: "A1",
    name: "Anika",
    skills: ["api"],
    capacityPoints: 2,
  };
  const requests = [
    request("R0", { priority: 2, createdAt: "2026-11-10T08:00:00Z" }),
    request("R3", { priority: 1, createdAt: "2026-11-10T09:30:00Z" }),
    request("R2", { priority: 1, createdAt: "2026-11-10T09:10:00.000Z" }),
    request("R1", { priority: 1, createdAt: "2026-11-10T09:10:00Z" }),
    request("R4", { priority: 1, createdAt: "2026-11-10T09:00:00Z" }),
  ];
  const result = assignRequests([agent], requests);
  assert.deepEqual(
    result.requests.filter((r) => r.assignedAgentId).map((r) => r.id),
    ["R1", "R4"],
  );
  assert.deepEqual(result.summary.unassignedIds, ["R2", "R3", "R0"]);
});

test("rerunning the assignment keeps all existing assignments and reasons", () => {
  const requests = [
    request("R1", { effortPoints: 5 }),
    request("R2", { effortPoints: 4 }),
    request("R3", { effortPoints: 1 }),
    request("R4", { skill: "security" }),
  ];
  const first = assignRequests(agents, requests);
  const second = assignRequests(agents, first.requests);
  assert.equal(first.summary.assignedCount, 2);
  assert.equal(second.summary.assignedCount, 0);
  assert.deepEqual(second.requests, first.requests);
  assert.deepEqual(second.summary.unassigned, first.summary.unassigned);
  assert.ok(
    requests.every(
      (r) => r.assignedAgentId === null && r.unassignedReason === null,
    ),
  );
  // A new higher-priority request cannot displace an old assignment.
  const third = assignRequests(agents, [
    ...second.requests,
    request("R5", { priority: 1 }),
  ]);
  assert.deepEqual(third.requests.slice(0, 4), second.requests);
  assert.equal(third.requests[4].unassignedReason, "no_capacity");
});
