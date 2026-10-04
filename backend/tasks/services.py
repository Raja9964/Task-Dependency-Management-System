from collections import defaultdict, deque

from django.db import IntegrityError, transaction

from .models import Task, TaskDependency

Status = Task.Status


class DependencyError(Exception):
    pass


class DuplicateDependency(DependencyError):
    pass


class CycleError(DependencyError):
    def __init__(self, path):
        self.path = path
        super().__init__(
            "Adding this dependency would create a cycle: "
            + " → ".join(task.title for task in path)
        )


class InvalidStatusChange(ValueError):
    pass


def find_cycle(task_id, depends_on_id):
    """Return the closed path of task ids that `task_id -> depends_on_id` would create, or None."""
    if task_id == depends_on_id:
        return [task_id, task_id]

    graph = defaultdict(list)
    for src, dst in TaskDependency.objects.values_list("task_id", "depends_on_id"):
        graph[src].append(dst)

    # BFS from the prerequisite: if it can already reach the task, the new edge closes a loop.
    parents = {depends_on_id: None}
    queue = deque([depends_on_id])
    while queue:
        node = queue.popleft()
        for nxt in graph[node]:
            if nxt in parents:
                continue
            parents[nxt] = node
            if nxt == task_id:
                path = [nxt]
                while path[-1] != depends_on_id:
                    path.append(parents[path[-1]])
                return [task_id, *reversed(path)]
            queue.append(nxt)
    return None


def derive_status(current, dependency_statuses):
    if current == Status.COMPLETED:
        return current
    if any(status != Status.COMPLETED for status in dependency_statuses):
        return Status.BLOCKED
    if current == Status.BLOCKED:
        return Status.PENDING
    return current


def unfinished_dependencies(task):
    return Task.objects.filter(pk__in=task.dependencies.values("depends_on")).exclude(
        status=Status.COMPLETED
    )


def check_status_change(task, new_status):
    if task is not None and task.status == new_status:
        return
    if new_status == Status.BLOCKED:
        raise InvalidStatusChange(
            "Blocked is set automatically while a task has unfinished dependencies."
        )
    if task is not None and new_status in (Status.IN_PROGRESS, Status.COMPLETED):
        titles = list(unfinished_dependencies(task).values_list("title", flat=True))
        if titles:
            raise InvalidStatusChange("Finish these dependencies first: " + ", ".join(titles) + ".")


def refresh_statuses(task_ids):
    """Re-derive the given tasks and keep walking downstream while anything changes."""
    queue = deque(task_ids)
    while queue:
        task = Task.objects.get(pk=queue.popleft())
        dependency_statuses = task.dependencies.values_list("depends_on__status", flat=True)
        new_status = derive_status(task.status, dependency_statuses)
        if new_status == task.status:
            continue
        task.status = new_status
        task.save(update_fields=["status", "updated_at"])
        queue.extend(task.dependents.values_list("task_id", flat=True))


def propagate_status(task):
    refresh_statuses([task.pk, *task.dependents.values_list("task_id", flat=True)])


@transaction.atomic
def add_dependency(task, depends_on):
    if TaskDependency.objects.filter(task=task, depends_on=depends_on).exists():
        raise DuplicateDependency(f'"{task}" already depends on "{depends_on}".')

    cycle = find_cycle(task.pk, depends_on.pk)
    if cycle:
        tasks = Task.objects.in_bulk(cycle)
        raise CycleError([tasks[pk] for pk in cycle])

    try:
        dependency = TaskDependency.objects.create(task=task, depends_on=depends_on)
    except IntegrityError:
        raise DuplicateDependency(f'"{task}" already depends on "{depends_on}".') from None

    refresh_statuses([task.pk])
    return dependency


@transaction.atomic
def remove_dependency(task, depends_on_id):
    deleted, _ = TaskDependency.objects.filter(task=task, depends_on_id=depends_on_id).delete()
    if deleted:
        refresh_statuses([task.pk])
    return bool(deleted)


@transaction.atomic
def delete_task(task):
    dependent_ids = list(task.dependents.values_list("task_id", flat=True))
    task.delete()
    refresh_statuses(dependent_ids)
