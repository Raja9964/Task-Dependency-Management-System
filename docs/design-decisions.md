# Design decisions

## 1. Dependencies form a DAG, and the API enforces it

Tasks and their dependencies are a directed graph: an edge `task -> depends_on` means the task cannot
start until `depends_on` is completed. Cycles would leave every task in the loop waiting forever, so
the API refuses any edge that would close one.

**How:** before inserting `A -> B`, the service asks "can B already reach A?". It loads the edge
list in one query, runs a breadth-first search from B, and keeps a parent pointer for every visited
node. If the search reaches A, walking the parent pointers back gives the existing path
`B -> ... -> A`, and prefixing A gives the closed loop `A -> B -> ... -> A`. That path, with task
titles, is returned in the 400 response so the UI can show exactly which tasks are involved.

**Why BFS over recursive DFS:** both are O(V + E), but BFS returns the shortest loop (the clearest
explanation for the user) and has no recursion-depth limit.

The database backs this up with a `UniqueConstraint(task, depends_on)` and a `CheckConstraint`
that forbids self-references, so duplicates cannot slip in through a race or the admin.

## 2. One status rule, applied everywhere

Statuses are `pending`, `in_progress`, `completed` and `blocked`. Users choose the first three;
`blocked` is derived:

| Current status | Dependencies | Result |
| --- | --- | --- |
| `completed` | anything | stays `completed` (never downgraded automatically) |
| any other | at least one not completed | `blocked` |
| `blocked` | all completed (or none) | `pending`, ready to start |
| `pending` / `in_progress` | all completed (or none) | unchanged |

The API also refuses to move a task to `in_progress` or `completed` while it still has unfinished
dependencies, and refuses `blocked` as a manual value.

Every write that can change readiness runs the same propagation: changing a status, adding or
removing a dependency, and deleting a task. Propagation is a breadth-first walk over dependents
that re-derives each task and only continues past tasks whose status actually changed, so it
reaches the whole downstream graph but stops as soon as nothing changes.

**Why store a derived status instead of computing it on read:** reads (list, board, graph) are far
more frequent than writes, and a stored status keeps them to a fixed number of queries. The cost is
that writes must keep it consistent, which is why all of them go through the service layer.

## 3. Business logic lives in a service layer

`tasks/services.py` owns cycle detection, the status rule and every multi-step write, each wrapped
in a transaction. Views only parse input, call a service and shape the response. This keeps the
rules testable without HTTP and keeps the viewset small.

## 4. REST API on a DRF viewset

A `ModelViewSet` provides task CRUD, with two extra actions for adding and removing dependencies.
Errors use proper status codes: 404 for unknown or malformed ids, 400 for validation errors and
cycles, 409 for duplicate dependencies. The task list prefetches dependency ids, so it runs three
queries regardless of size; the graph endpoint runs two.

## 5. Configuration through the environment

Settings come from environment variables (optionally a `backend/.env` file). SQLite is the
default so the project runs with no setup; `DB_ENGINE=mysql` switches to MySQL. `SECRET_KEY` is
required whenever `DEBUG` is off, and CORS is limited to an explicit list of origins.

## 6. Frontend

React with TypeScript, Vite and Tailwind CSS. TanStack Query holds server state; every mutation
invalidates the task list, because one change can ripple through the statuses of many tasks and
the server is the source of truth for that. The graph view uses React Flow with a dagre layout
(left to right, prerequisites first) and is lazy-loaded so the list view does not pay for it.

## 7. A live demo without a server

GitHub Pages only hosts static files, and a demo that first needs Django running is one few people
will try. The Pages build therefore runs the API in the browser:

- The query hooks talk to a single `TaskApi` interface. The default build implements it with
  `fetch`; building with `VITE_DEMO=true` swaps in `frontend/src/demo/`, so the list, board,
  graph and task panel never know which one they are using.
- `demo/services.ts` is a direct port of `services.py`, and `demo/server.ts` mirrors the viewset
  and serializer: the same validation messages, the same 400/404/409 responses and the same cycle
  payload.
- State is one JSON document in localStorage. Each write loads it, changes a copy and saves only if
  nothing threw, which plays the role of `transaction.atomic`. Ids keep counting up after deletes,
  as they do in the database.

**Trade-off:** the rules now exist twice. To catch drift, the backend test cases are ported to
Vitest and run against the port, including a check that the seeded project matches what
`seed_demo` creates, and the Pages workflow runs them before every deploy. A rule change still has
to be made in both places.

## Known limitations

- There is no authentication; the API is meant for a single user or a trusted network.
- Two concurrent requests that each add half of a cycle could both pass the check. Serializing
  dependency writes (for example with a database lock) would close that gap if it ever mattered.
