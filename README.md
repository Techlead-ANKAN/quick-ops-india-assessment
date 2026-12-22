# QuickOps

QuickOps is a simple queue management app for an operations coordinator. It helps them assign requests to agents based on the required skills, request priority, and available capacity. Requests that cannot be assigned stay in the queue with a reason.

The app uses Next.js, TypeScript and SQLite. Assignment is handled entirely by rule-based TypeScript logic. There are no AI models, LLMs or AI APIs used by the application.

## Run locally

Node.js 22.13 or newer is required. Node.js 24 is recommended. SQLite comes with Node, so a separate database setup is unnecessary.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). On the first run, the app loads three agents and nine requests from `seed.json`. You can add requests, filter the queue and run the assignment.

The database is saved at `data/quickops.sqlite`. New requests and assignments are retained after a restart. Set `QUICKOPS_DB_PATH` if you need to use a different database file.

For a production build, run the following commands.

```sh
npm run build
npm start
```

## How assignment works

1. Take all unassigned requests and sort them by priority, creation time and request ID.
2. Find agents who have the required skill and enough remaining capacity.
3. Pick the agent with the most capacity left after assignment. If there is a tie, pick the lowest agent ID.
4. If nobody is eligible, save `no_matching_skill` or `no_capacity` as the reason.

Existing assignments are preserved. With the supplied seed data, the first run assigns six requests. R105 remains unassigned because no agent has the security skill. R106 and R108 remain unassigned because of insufficient capacity. Running assignment again without adding requests assigns zero.

## API

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/agents` | List agents, skills, and used and remaining capacity. |
| GET | `/api/requests` | List sorted requests with `assignedAgentId` and `unassignedReason`. |
| POST | `/api/requests` | Create a request and return it with status `201`. |
| POST | `/api/assign` | Assign pending requests and return the run summary. |

Example body for `POST /api/requests`

```json
{
  "title": "Investigate export delay",
  "priority": 1,
  "skill": "data",
  "effortPoints": 2
}
```

The title must be 3–120 characters after trimming. Priority must be 1, 2 or 3, skill must be `api`, `ui`, `data` or `security`, and effort must be a whole number from 1 to 5. The server generates the ID and creation time. Invalid input returns status `400` with an error message and field errors where applicable. Unexpected server errors return `500`.

Example response from `POST /api/assign` using the original seed

```json
{
  "assignedCount": 6,
  "unassignedIds": ["R105", "R106", "R108"],
  "unassigned": [
    { "id": "R105", "reason": "no_matching_skill" },
    { "id": "R106", "reason": "no_capacity" },
    { "id": "R108", "reason": "no_capacity" }
  ]
}
```

## Tests

```sh
npm test
npm run typecheck
```

The tests cover assignment order, skill matching, capacity, ties, reruns and input validation. There is also an integration test for the API and persistence, using a temporary database file.

## Design Notes

SQLite fits the scope of this project since it keeps the data in a single local file. The main tables are `agents` and `requests`, with a small `metadata` table to track whether the seed data has already been loaded. Each request stores its assigned agent ID and unassigned reason. Remaining capacity is calculated from the effort of assigned requests.

The assignment logic lives in `src/lib/assignment.ts` as a pure function, which makes it easy to test separately from the database. The store runs assignment in a transaction so the updates are saved together and overlapping runs use consistent capacity values.

The main assumption is that capacity stays occupied by assigned requests. Skills are matched exactly, and newly created requests remain pending until assignment is run.

With more time, I would add request completion and assignment history so an agent's capacity can be released when their work is finished.
