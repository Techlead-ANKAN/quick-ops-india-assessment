"use client";

import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  CircleDot,
  ClipboardList,
  Clock3,
  Layers3,
  LoaderCircle,
  Plus,
  SlidersHorizontal,
  UsersRound,
  X,
  Zap,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { compareRequests } from "@/lib/assignment";
import {
  PRIORITIES,
  SKILLS,
  type AgentCapacity,
  type AssignmentSummary,
  type CreateRequestInput,
  type Priority,
  type RequestRecord,
  type Skill,
} from "@/lib/types";
import {
  validateRequest,
  ValidationError,
  type FieldErrors,
} from "@/lib/validation";

const priorityLabels: Record<Priority, string> = {
  1: "High",
  2: "Medium",
  3: "Low",
};
const skillLabels: Record<Skill, string> = {
  api: "API",
  ui: "UI",
  data: "Data",
  security: "Security",
};

class ApiError extends Error {
  constructor(
    message: string,
    public readonly fieldErrors: FieldErrors = {},
  ) {
    super(message);
  }
}

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...options });
  const body = await response.json().catch(() => null);
  if (!response.ok || body === null) {
    throw new ApiError(
      body?.error ||
        "The server could not complete the request. Please try again.",
      body?.fieldErrors,
    );
  }
  return body as T;
}

function messageFor(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
}

function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <span className={`priority-badge priority-${priority}`}>
      <span className="priority-dot" />P{priority} {priorityLabels[priority]}
    </span>
  );
}

function SkillBadge({ skill }: { skill: Skill }) {
  return (
    <span className={`skill-badge skill-${skill}`}>{skillLabels[skill]}</span>
  );
}

function Avatar({
  agent,
  small = false,
}: {
  agent: AgentCapacity;
  small?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={`avatar avatar-${agent.id} ${small ? "avatar-small" : ""}`}
    >
      {agent.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

function AssignmentCell({
  request,
  agent,
}: {
  request: RequestRecord;
  agent?: AgentCapacity;
}) {
  if (agent) {
    return (
      <span className="assigned-person">
        <Avatar agent={agent} small />
        <span>
          {agent.name}
          <small>Assigned</small>
        </span>
      </span>
    );
  }
  if (request.unassignedReason) {
    return (
      <span className="assignment-status blocked">
        <AlertCircle size={15} />
        <span>
          Unassigned
          <small>
            {request.unassignedReason === "no_matching_skill"
              ? "No matching skill"
              : "Insufficient capacity"}
          </small>
        </span>
      </span>
    );
  }
  return (
    <span className="assignment-status pending">
      <Clock3 size={15} />
      <span>
        Pending<small>Awaiting assignment</small>
      </span>
    </span>
  );
}

function StatCard({
  label,
  value,
  detail,
  icon,
  variant,
}: {
  label: string;
  value: string | number;
  detail: string;
  icon: ReactNode;
  variant: string;
}) {
  return (
    <div className="stat-card">
      <div className="stat-heading">
        <span>{label}</span>
        <span className={`stat-icon ${variant}`}>{icon}</span>
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-detail">{detail}</div>
    </div>
  );
}

function AgentPanel({
  agents,
  loading,
}: {
  agents: AgentCapacity[];
  loading: boolean;
}) {
  const total = agents.reduce((sum, a) => sum + a.capacityPoints, 0);
  const remaining = agents.reduce((sum, a) => sum + a.remainingPoints, 0);
  return (
    <aside className="panel agent-panel" aria-labelledby="agent-heading">
      <div className="panel-heading agent-heading">
        <div>
          <h2 id="agent-heading">Agent capacity</h2>
          <p>
            {loading
              ? "Loading agents…"
              : `${agents.length} agents · ${remaining} of ${total} points available`}
          </p>
        </div>
        <UsersRound size={20} className="muted-icon" />
      </div>
      {agents.map((agent) => (
        <div className="agent-card" key={agent.id}>
          <div className="agent-top">
            <Avatar agent={agent} />
            <div className="agent-name">
              <strong>{agent.name}</strong>
              <span>{agent.id}</span>
            </div>
            <span
              className={`availability ${agent.remainingPoints === 0 ? "full" : ""}`}
            >
              {agent.remainingPoints === 0 ? "At capacity" : "Available"}
            </span>
          </div>
          <div className="agent-skills">
            {agent.skills.map((skill) => (
              <SkillBadge key={skill} skill={skill} />
            ))}
          </div>
          <div className="capacity-label">
            <span>Capacity used</span>
            <strong>
              {agent.assignedPoints}
              <span> / {agent.capacityPoints} pts</span>
            </strong>
          </div>
          <div
            className="capacity-track"
            role="progressbar"
            aria-label={`${agent.name} capacity used`}
            aria-valuenow={agent.assignedPoints}
            aria-valuemin={0}
            aria-valuemax={agent.capacityPoints}
          >
            <div
              className={`capacity-fill ${agent.remainingPoints === 0 ? "capacity-full" : ""}`}
              style={{
                width: `${agent.capacityPoints ? Math.min(100, (agent.assignedPoints / agent.capacityPoints) * 100) : 0}%`,
              }}
            />
          </div>
        </div>
      ))}
      {!loading && agents.length === 0 && (
        <p className="agent-empty">No agents found.</p>
      )}
    </aside>
  );
}

function RequestDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (request: RequestRecord) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<Priority>(2);
  const [skill, setSkill] = useState<Skill>("api");
  const [effort, setEffort] = useState("1");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setError("");
    let input: CreateRequestInput;
    try {
      input = validateRequest({
        title,
        priority,
        skill,
        effortPoints: Number(effort),
      });
    } catch (err) {
      if (err instanceof ValidationError) setErrors(err.fieldErrors);
      setError(messageFor(err));
      return;
    }

    setSaving(true);
    try {
      const request = await fetchJson<RequestRecord>("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      onCreated(request);
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors);
      setError(messageFor(err));
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="request-dialog"
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
    >
      <div className="dialog-heading">
        <div>
          <h2 id="dialog-title">New request</h2>
          <p>Add an operational request to the assignment queue.</p>
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label="Close form"
          disabled={saving}
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      <form noValidate onSubmit={submit}>
        <div className="dialog-fields">
          {error && (
            <div className="form-error" role="alert">
              <AlertCircle size={17} />
              {error}
            </div>
          )}
          <label className="field" htmlFor="request-title">
            <span>Request title</span>
            <input
              id="request-title"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Fix export timeout"
              aria-invalid={!!errors.title}
              aria-describedby={errors.title ? "title-error" : "title-hint"}
              disabled={saving}
              required
            />
            {errors.title ? (
              <small className="field-error" id="title-error">
                {errors.title}
              </small>
            ) : (
              <small id="title-hint">3–120 characters</small>
            )}
          </label>
          <div className="form-row">
            <label className="field" htmlFor="request-priority">
              <span>Priority</span>
              <div className="select-wrap">
                <select
                  id="request-priority"
                  value={priority}
                  onChange={(e) =>
                    setPriority(Number(e.target.value) as Priority)
                  }
                  disabled={saving}
                  aria-invalid={!!errors.priority}
                  aria-describedby={
                    errors.priority ? "priority-error" : undefined
                  }
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      P{p} — {priorityLabels[p]}
                    </option>
                  ))}
                </select>
                <ChevronDown size={16} />
              </div>
              {errors.priority && (
                <small id="priority-error" className="field-error">
                  {errors.priority}
                </small>
              )}
            </label>
            <label className="field" htmlFor="request-skill">
              <span>Required skill</span>
              <div className="select-wrap">
                <select
                  id="request-skill"
                  value={skill}
                  onChange={(e) => setSkill(e.target.value as Skill)}
                  disabled={saving}
                  aria-invalid={!!errors.skill}
                  aria-describedby={errors.skill ? "skill-error" : undefined}
                >
                  {SKILLS.map((s) => (
                    <option key={s} value={s}>
                      {skillLabels[s]}
                    </option>
                  ))}
                </select>
                <ChevronDown size={16} />
              </div>
              {errors.skill && (
                <small id="skill-error" className="field-error">
                  {errors.skill}
                </small>
              )}
            </label>
          </div>
          <label className="field" htmlFor="request-effort">
            <span>Effort points</span>
            <input
              id="request-effort"
              type="number"
              min="1"
              max="5"
              step="1"
              value={effort}
              onChange={(e) => setEffort(e.target.value)}
              disabled={saving}
              aria-invalid={!!errors.effortPoints}
              aria-describedby={
                errors.effortPoints ? "effort-error" : "effort-hint"
              }
              required
            />
            {errors.effortPoints ? (
              <small id="effort-error" className="field-error">
                {errors.effortPoints}
              </small>
            ) : (
              <small id="effort-hint">
                Estimated effort, from 1 to 5 points.
              </small>
            )}
          </label>
        </div>
        <div className="dialog-actions">
          <button
            type="button"
            className="button secondary"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={saving}>
            {saving ? (
              <LoaderCircle className="spin" size={17} />
            ) : (
              <Plus size={18} />
            )}
            {saving ? "Adding request…" : "Add request"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function AssignmentNotice({ summary }: { summary: AssignmentSummary }) {
  const noSkill = summary.unassigned.filter(
    (item) => item.reason === "no_matching_skill",
  ).length;
  const noCapacity = summary.unassigned.filter(
    (item) => item.reason === "no_capacity",
  ).length;
  const reasons = [
    noSkill ? `${noSkill} with no matching skill` : "",
    noCapacity ? `${noCapacity} with insufficient capacity` : "",
  ]
    .filter(Boolean)
    .join(" and ");
  return (
    <>
      <strong>
        {summary.assignedCount === 0
          ? "No new assignments made."
          : `${summary.assignedCount} ${summary.assignedCount === 1 ? "request" : "requests"} assigned successfully.`}
      </strong>
      <span>
        {summary.unassignedIds.length === 0
          ? "All requests are assigned."
          : `${summary.unassignedIds.length} ${summary.unassignedIds.length === 1 ? "remains" : "remain"} unassigned (${reasons}).`}
      </span>
    </>
  );
}

export default function QueueDashboard() {
  const [requests, setRequests] = useState<RequestRecord[]>([]);
  const [agents, setAgents] = useState<AgentCapacity[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState<
    | { type: "created"; title: string }
    | { type: "assignment"; summary: AssignmentSummary }
    | null
  >(null);
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [assignmentFilter, setAssignmentFilter] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(false);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setLoadError("");
    try {
      const [nextRequests, nextAgents] = await Promise.all([
        fetchJson<RequestRecord[]>("/api/requests", { signal }),
        fetchJson<AgentCapacity[]>("/api/agents", { signal }),
      ]);
      if (!signal?.aborted) {
        setRequests(nextRequests.sort(compareRequests));
        setAgents(nextAgents);
      }
    } catch (err) {
      if (!signal?.aborted) setLoadError(messageFor(err));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);

  async function runAssignment() {
    setRunning(true);
    setActionError("");
    setNotice(null);
    try {
      const summary = await fetchJson<AssignmentSummary>("/api/assign", {
        method: "POST",
      });
      setNotice({ type: "assignment", summary });
      await refresh();
    } catch (err) {
      setActionError(messageFor(err));
    } finally {
      setRunning(false);
    }
  }

  function requestCreated(request: RequestRecord) {
    setDialogOpen(false);
    setActionError("");
    setNotice({ type: "created", title: request.title });
    setPriorityFilter("all");
    setAssignmentFilter("all");
    void refresh();
  }

  const assignedCount = requests.filter(
    (request) => request.assignedAgentId !== null,
  ).length;
  const unassignedCount = requests.length - assignedCount;
  const remainingPoints = agents.reduce(
    (total, agent) => total + agent.remainingPoints,
    0,
  );
  const capacityPoints = agents.reduce(
    (total, agent) => total + agent.capacityPoints,
    0,
  );
  const visibleRequests = requests.filter(
    (request) =>
      (priorityFilter === "all" ||
        request.priority === Number(priorityFilter)) &&
      (assignmentFilter === "all" ||
        (assignmentFilter === "assigned"
          ? request.assignedAgentId !== null
          : request.assignedAgentId === null)),
  );
  const filtered = priorityFilter !== "all" || assignmentFilter !== "all";
  const initialLoading = loading && requests.length === 0;
  const busy = loading || running;

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-mark">
              <Layers3 size={23} strokeWidth={2.3} />
            </span>
            <span>
              Quick<span className="brand-accent">Ops</span>
            </span>
          </div>
          <span className="topbar-label">
            <ClipboardList size={16} /> Operations queue
          </span>
        </div>
      </header>
      <main className="workspace">
        <section className="page-heading">
          <div>
            <h1>Request queue</h1>
            <p>Coordinate operational requests and allocate agent capacity.</p>
          </div>
          <div className="page-actions">
            <button
              className="button secondary"
              onClick={() => setDialogOpen(true)}
              disabled={busy}
            >
              <Plus size={18} /> New request
            </button>
            <button
              className="button primary"
              onClick={runAssignment}
              disabled={busy || !!loadError}
            >
              {running ? (
                <LoaderCircle className="spin" size={18} />
              ) : (
                <Zap size={18} />
              )}
              {running ? "Assigning…" : "Run assignment"}
            </button>
          </div>
        </section>

        <section
          className="stats-grid"
          aria-label="Queue overview"
          aria-busy={initialLoading}
        >
          <StatCard
            label="Total requests"
            value={initialLoading ? "—" : requests.length}
            detail="In the queue"
            icon={<ClipboardList size={19} />}
            variant="neutral"
          />
          <StatCard
            label="Assigned"
            value={initialLoading ? "—" : assignedCount}
            detail={
              requests.length
                ? `${Math.round((assignedCount / requests.length) * 100)}% of all requests`
                : "Of all requests"
            }
            icon={<CheckCircle2 size={19} />}
            variant="green"
          />
          <StatCard
            label="Unassigned"
            value={initialLoading ? "—" : unassignedCount}
            detail="Awaiting allocation"
            icon={<Clock3 size={19} />}
            variant="amber"
          />
          <StatCard
            label="Available capacity"
            value={initialLoading ? "—" : `${remainingPoints} pts`}
            detail={`Across ${agents.length} agents · ${capacityPoints} pts total`}
            icon={<CircleDot size={19} />}
            variant="blue"
          />
        </section>

        <div className="feedback" aria-live="polite" aria-atomic="true">
          {notice && (
            <div className="notice success">
              <CheckCircle2 size={21} />
              <div className="notice-content">
                {notice.type === "assignment" ? (
                  <AssignmentNotice summary={notice.summary} />
                ) : (
                  <>
                    <strong>Request added successfully.</strong>
                    <span>{notice.title} is ready for assignment.</span>
                  </>
                )}
              </div>
              <button
                className="icon-button"
                aria-label="Dismiss message"
                onClick={() => setNotice(null)}
              >
                <X size={17} />
              </button>
            </div>
          )}
          {actionError && (
            <div className="notice failure" role="alert">
              <AlertCircle size={21} />
              <div className="notice-content">
                <strong>Assignment could not be completed.</strong>
                <span>{actionError}</span>
              </div>
            </div>
          )}
          {loadError && (
            <div className="notice failure" role="alert">
              <AlertCircle size={21} />
              <div className="notice-content">
                <strong>Could not load the queue.</strong>
                <span>{loadError}</span>
              </div>
              <button
                className="button secondary compact"
                onClick={() => void refresh()}
                disabled={busy}
              >
                Retry
              </button>
            </div>
          )}
        </div>

        <div className="dashboard-grid">
          <section
            className="panel queue-panel"
            aria-labelledby="queue-heading"
            aria-busy={busy}
          >
            <div className="panel-heading queue-heading">
              <div>
                <h2 id="queue-heading">
                  Requests{" "}
                  <span className="count-badge">{requests.length}</span>
                </h2>
                <p>Sorted by priority, then oldest first.</p>
              </div>
            </div>
            <div className="filter-bar">
              <span className="filter-label">
                <SlidersHorizontal size={16} /> Filters
              </span>
              <label className="filter-select">
                <span className="sr-only">Priority filter</span>
                <span className="select-wrap">
                  <select
                    aria-label="Priority filter"
                    value={priorityFilter}
                    onChange={(e) => setPriorityFilter(e.target.value)}
                  >
                    <option value="all">All priorities</option>
                    {PRIORITIES.map((p) => (
                      <option value={p} key={p}>
                        P{p} — {priorityLabels[p]}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={15} />
                </span>
              </label>
              <label className="filter-select">
                <span className="sr-only">Assignment filter</span>
                <span className="select-wrap">
                  <select
                    aria-label="Assignment filter"
                    value={assignmentFilter}
                    onChange={(e) => setAssignmentFilter(e.target.value)}
                  >
                    <option value="all">All assignments</option>
                    <option value="assigned">Assigned</option>
                    <option value="unassigned">Unassigned</option>
                  </select>
                  <ChevronDown size={15} />
                </span>
              </label>
              {filtered && (
                <button
                  className="text-button"
                  onClick={() => {
                    setPriorityFilter("all");
                    setAssignmentFilter("all");
                  }}
                >
                  Clear
                </button>
              )}
            </div>
            <div className="table-container">
              <table className="requests-table">
                <thead>
                  <tr>
                    <th scope="col">Request</th>
                    <th scope="col">Priority</th>
                    <th scope="col">Skill</th>
                    <th scope="col">Effort</th>
                    <th scope="col">Assignment</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRequests.map((request) => (
                    <tr key={request.id}>
                      <td className="request-cell" data-label="Request">
                        <strong>{request.title}</strong>
                        <span
                          title={`${request.id} · Created ${request.createdAt}`}
                        >
                          {request.id}
                        </span>
                      </td>
                      <td data-label="Priority">
                        <PriorityBadge priority={request.priority} />
                      </td>
                      <td data-label="Skill">
                        <SkillBadge skill={request.skill} />
                      </td>
                      <td data-label="Effort">
                        <span className="effort-value">
                          {request.effortPoints}{" "}
                          <span>
                            {request.effortPoints === 1 ? "pt" : "pts"}
                          </span>
                        </span>
                      </td>
                      <td data-label="Assignment">
                        <AssignmentCell
                          request={request}
                          agent={agents.find(
                            (agent) => agent.id === request.assignedAgentId,
                          )}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {initialLoading ? (
                <div className="empty-state">
                  <LoaderCircle className="spin" size={25} />
                  <strong>Loading requests…</strong>
                </div>
              ) : (
                visibleRequests.length === 0 && (
                  <div className="empty-state">
                    <ClipboardList size={28} />
                    <strong>
                      {filtered
                        ? "No matching requests"
                        : "No requests to display"}
                    </strong>
                    <span>
                      {filtered
                        ? "Try adjusting your filters."
                        : loadError
                          ? "Retry loading the queue."
                          : "Add a new request to get started."}
                    </span>
                  </div>
                )
              )}
            </div>
            <footer className="table-footer">
              <span>
                Showing {visibleRequests.length} of {requests.length} requests
              </span>
              <span className="table-footer-order">
                <span className="legend-dot" /> P1 is highest priority
              </span>
            </footer>
          </section>
          <AgentPanel agents={agents} loading={loading} />
        </div>
      </main>
      {dialogOpen && (
        <RequestDialog
          onClose={() => setDialogOpen(false)}
          onCreated={requestCreated}
        />
      )}
    </>
  );
}
