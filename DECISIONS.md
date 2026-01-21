Task Dependency Management System – Design Decisions

This document outlines the key technical and architectural decisions made while building the Task Dependency Management System.
The focus was on correctness, clarity, and maintainability, while staying within the assignment constraints.

1. Circular Dependency Detection
Problem

Tasks can depend on other tasks, forming a directed graph.
When adding a new dependency, the system must detect and prevent circular dependencies, such as:

A → B → C → A

Allowing such cycles would create invalid task graphs and block proper execution.

Decision

I implemented Depth-First Search (DFS) to detect circular dependencies when adding a new dependency.

Why DFS?

Task dependencies naturally form a directed graph

DFS is well-suited for:

Traversing dependency chains

Detecting cycles

Tracking the exact cycle path

Time complexity is O(V + E), which is efficient for the assignment scale (20–30 tasks)

How It Works

When adding a dependency:

Task X depends on Task Y


The algorithm checks:

“Does Task Y already depend (directly or indirectly) on Task X?”

If yes:

A cycle exists

The dependency is rejected

The exact cycle path is returned for user feedback

Benefits

Prevents invalid task graphs

Provides clear and actionable error feedback

Scales well within assignment constraints

2. Service Layer for Business Logic
Decision

All core business logic (cycle detection, status updates) is implemented in a service layer (tasks/services.py) instead of inside views.

Why?

Keeps views thin and readable

Separates business logic from request/response handling

Improves testability and maintainability

Reflects real-world backend architecture practices

Example Responsibilities

detect_cycle() → Circular dependency detection

update_task_status() → Status calculation logic

cascade_status_update() → Propagating status changes to dependent tasks

3. Task Status Auto-Update Rules
Rules Implemented

If any dependency is blocked → task becomes blocked

If all dependencies are completed → task becomes in_progress

If dependencies exist but are not all completed → task remains pending

When a task is marked completed, all dependent tasks are re-evaluated

Decision Rationale

Prevents premature execution of tasks

Enforces correct dependency order

Mirrors real-world workflow and task management systems

4. REST API Design
Decision

Used Django REST Framework (DRF) with function-based views.

Why?

Clear and explicit control over request handling

Easy integration of custom validation (cycle detection)

Avoids unnecessary complexity for a medium-sized API

Key APIs

GET /api/tasks/ – List all tasks

POST /api/tasks/ – Create a task

PUT /api/tasks/{id}/ – Update task (with cascade logic)

POST /api/tasks/{id}/dependencies/ – Add dependency with cycle check

GET /api/graph/ – Retrieve dependency graph data

5. Graph Visualization Approach
Decision

Implemented the dependency graph using pure SVG, without external graph libraries.

Why?

Assignment explicitly disallowed libraries like D3.js or Cytoscape

SVG provides full control over rendering

Simple hierarchical layout is sufficient and readable

Easier to maintain and explain during interviews

Implementation Details

Tasks rendered as nodes (circles)

Dependencies rendered as directed arrows

Node color reflects task status

Vertical layout for visual clarity

6. Frontend Architecture (React)
Decisions

Functional components with React Hooks (useState, useEffect)

Axios-based service layer for API calls

Separate components for:

Task list

Task creation and updates

Dependency management

Graph visualization

Why?

Clear separation of concerns

Simple and predictable state management

Aligns with modern React best practices

7. Error Handling & User Experience
Implemented

Frontend validation for self-dependencies

Backend validation for circular dependencies

User-friendly error messages

Loading and disabled states for async actions

Benefits

Prevents invalid actions early

Improves overall user experience

Demonstrates attention to edge cases and robustness

Conclusion

The system prioritizes:

Correctness over complexity

Clear separation of concerns

Maintainable and scalable architecture

All design decisions were made to balance clarity, performance, and assignment constraints, while reflecting real-world backend and frontend engineering practices.