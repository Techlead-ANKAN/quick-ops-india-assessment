export const SKILLS = ["api", "ui", "data", "security"] as const;
export const PRIORITIES = [1, 2, 3] as const;

export type Skill = (typeof SKILLS)[number];
export type Priority = (typeof PRIORITIES)[number];
export type UnassignedReason = "no_matching_skill" | "no_capacity";

export interface CreateRequestInput {
  title: string;
  priority: Priority;
  skill: Skill;
  effortPoints: number;
}

export interface RequestRecord extends CreateRequestInput {
  id: string;
  createdAt: string;
  assignedAgentId: string | null;
  unassignedReason: UnassignedReason | null;
}

export interface Agent {
  id: string;
  name: string;
  skills: Skill[];
  capacityPoints: number;
}

export interface AgentCapacity extends Agent {
  assignedPoints: number;
  remainingPoints: number;
}

export interface AssignmentSummary {
  assignedCount: number;
  unassignedIds: string[];
  unassigned: { id: string; reason: UnassignedReason }[];
}
