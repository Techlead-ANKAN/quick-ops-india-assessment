import type { Agent, AssignmentSummary, RequestRecord } from "./types";

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function compareRequests(a: RequestRecord, b: RequestRecord): number {
  return (
    a.priority - b.priority ||
    Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
    compareIds(a.id, b.id)
  );
}

export function assignRequests(
  agents: Agent[],
  requests: RequestRecord[],
): {
  requests: RequestRecord[];
  summary: AssignmentSummary;
} {
  const remaining = new Map(
    agents.map((agent) => [agent.id, agent.capacityPoints]),
  );

  for (const request of requests) {
    if (request.assignedAgentId !== null) {
      const capacity = remaining.get(request.assignedAgentId);
      if (capacity === undefined) throw new Error("Unknown assigned agent");
      remaining.set(request.assignedAgentId, capacity - request.effortPoints);
    }
  }

  const nextRequests = requests.map((request) => ({ ...request }));
  const pending = nextRequests
    .filter((request) => request.assignedAgentId === null)
    .sort(compareRequests);
  const unassigned: AssignmentSummary["unassigned"] = [];
  let assignedCount = 0;

  for (const request of pending) {
    const matching = agents.filter((agent) =>
      agent.skills.includes(request.skill),
    );
    const eligible = matching
      .filter((agent) => remaining.get(agent.id)! >= request.effortPoints)
      .sort(
        (a, b) =>
          remaining.get(b.id)! - remaining.get(a.id)! || compareIds(a.id, b.id),
      );

    const chosen = eligible[0];
    if (chosen) {
      request.assignedAgentId = chosen.id;
      request.unassignedReason = null;
      remaining.set(
        chosen.id,
        remaining.get(chosen.id)! - request.effortPoints,
      );
      assignedCount++;
    } else {
      const reason =
        matching.length === 0 ? "no_matching_skill" : "no_capacity";
      request.unassignedReason = reason;
      unassigned.push({ id: request.id, reason });
    }
  }

  return {
    requests: nextRequests,
    summary: {
      assignedCount,
      unassignedIds: unassigned.map(({ id }) => id),
      unassigned,
    },
  };
}
