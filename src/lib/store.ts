import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import seed from "../../seed.json";
import { assignRequests, compareRequests } from "./assignment";
import type {
  AgentCapacity,
  AssignmentSummary,
  CreateRequestInput,
  RequestRecord,
  Skill,
} from "./types";

const REQUEST_COLUMNS = `id, title, priority, created_at AS createdAt, skill,
  effort_points AS effortPoints, assigned_agent_id AS assignedAgentId,
  unassigned_reason AS unassignedReason`;

function transaction<T>(db: DatabaseSync, operation: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = operation();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function initialize(db: DatabaseSync) {
  transaction(db, () => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS agents (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        skills TEXT NOT NULL,
        capacity_points INTEGER NOT NULL CHECK (capacity_points >= 0)
      );
      CREATE TABLE IF NOT EXISTS requests (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 3 AND 120),
        priority INTEGER NOT NULL CHECK (priority IN (1, 2, 3)),
        created_at TEXT NOT NULL,
        skill TEXT NOT NULL CHECK (skill IN ('api', 'ui', 'data', 'security')),
        effort_points INTEGER NOT NULL CHECK (effort_points BETWEEN 1 AND 5),
        assigned_agent_id TEXT REFERENCES agents(id),
        unassigned_reason TEXT CHECK (unassigned_reason IN ('no_matching_skill', 'no_capacity')),
        CHECK (assigned_agent_id IS NULL OR unassigned_reason IS NULL)
      );
      CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY);
    `);

    if (db.prepare("SELECT key FROM metadata WHERE key = 'seeded'").get())
      return;

    const insertAgent = db.prepare("INSERT INTO agents VALUES (?, ?, ?, ?)");
    for (const agent of seed.agents) {
      insertAgent.run(
        agent.id,
        agent.name,
        JSON.stringify(agent.skills),
        agent.capacityPoints,
      );
    }

    const insertRequest = db.prepare(`INSERT INTO requests
      (id, title, priority, created_at, skill, effort_points) VALUES (?, ?, ?, ?, ?, ?)`);
    for (const request of seed.requests) {
      insertRequest.run(
        request.id,
        request.title,
        request.priority,
        request.createdAt,
        request.skill,
        request.effortPoints,
      );
    }

    db.prepare("INSERT INTO metadata VALUES ('seeded')").run();
  });
}

function readRequests(db: DatabaseSync): RequestRecord[] {
  const rows = db
    .prepare(`SELECT ${REQUEST_COLUMNS} FROM requests`)
    .all() as unknown as RequestRecord[];
  return rows.sort(compareRequests);
}

function readAgents(db: DatabaseSync): AgentCapacity[] {
  const rows = db
    .prepare(
      `
    SELECT a.id, a.name, a.skills, a.capacity_points AS capacityPoints,
      COALESCE(SUM(r.effort_points), 0) AS assignedPoints
    FROM agents a LEFT JOIN requests r ON r.assigned_agent_id = a.id
    GROUP BY a.id ORDER BY a.id
  `,
    )
    .all() as unknown as (Omit<AgentCapacity, "skills" | "remainingPoints"> & {
    skills: string;
  })[];

  return rows.map((row) => ({
    ...row,
    skills: JSON.parse(row.skills) as Skill[],
    remainingPoints: row.capacityPoints - row.assignedPoints,
  }));
}

export class QueueStore {
  constructor(private readonly filename: string) {}

  private withDatabase<T>(operation: (db: DatabaseSync) => T): T {
    mkdirSync(path.dirname(this.filename), { recursive: true });
    const db = new DatabaseSync(this.filename);
    try {
      db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
      initialize(db);
      return operation(db);
    } finally {
      db.close();
    }
  }

  listAgents(): AgentCapacity[] {
    return this.withDatabase(readAgents);
  }

  listRequests(): RequestRecord[] {
    return this.withDatabase(readRequests);
  }

  createRequest(input: CreateRequestInput): RequestRecord {
    return this.withDatabase((db) => {
      const request: RequestRecord = {
        ...input,
        id: `R-${randomUUID()}`,
        createdAt: new Date().toISOString(),
        assignedAgentId: null,
        unassignedReason: null,
      };
      db.prepare(
        `INSERT INTO requests (id, title, priority, created_at, skill, effort_points)
        VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(
        request.id,
        request.title,
        request.priority,
        request.createdAt,
        request.skill,
        request.effortPoints,
      );
      return request;
    });
  }

  runAssignment(): AssignmentSummary {
    return this.withDatabase((db) =>
      transaction(db, () => {
        const current = readRequests(db);
        const { requests, summary } = assignRequests(readAgents(db), current);
        const update = db.prepare(
          "UPDATE requests SET assigned_agent_id = ?, unassigned_reason = ? WHERE id = ?",
        );

        for (let i = 0; i < requests.length; i++) {
          const request = requests[i];
          const previous = current[i];
          if (
            request.assignedAgentId !== previous.assignedAgentId ||
            request.unassignedReason !== previous.unassignedReason
          ) {
            update.run(
              request.assignedAgentId,
              request.unassignedReason,
              request.id,
            );
          }
        }
        return summary;
      }),
    );
  }
}

export function getStore(): QueueStore {
  return new QueueStore(
    process.env.QUICKOPS_DB_PATH ||
      path.join(process.cwd(), "data", "quickops.sqlite"),
  );
}
