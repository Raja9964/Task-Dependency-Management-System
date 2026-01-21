from .models import TaskDependency


def detect_cycle(start_task, target_task):
    """
    Detects if adding:
        start_task -> target_task
    will create a cycle.

    Returns:
        (True, path) if cycle exists
        (False, []) if no cycle
    """

    visited = set()
    path = []

    def dfs(current_task):
        visited.add(current_task)
        path.append(current_task.id)

        if current_task == target_task:
            return True

        dependencies = TaskDependency.objects.filter(task=current_task)
        for dep in dependencies:
            next_task = dep.depends_on
            if next_task not in visited:
                if dfs(next_task):
                    return True

        path.pop()
        return False

    has_cycle = dfs(start_task)
    return has_cycle, path if has_cycle else []

def update_task_status(task):
    """
    Updates task status based on its dependencies.
    """

    dependencies = TaskDependency.objects.filter(task=task)

    if not dependencies.exists():
        if task.status != "completed":
            task.status = "in_progress"
            task.save()
        return

    statuses = [dep.depends_on.status for dep in dependencies]

    if "blocked" in statuses:
        task.status = "blocked"
    elif all(status == "completed" for status in statuses):
        task.status = "in_progress"
    else:
        task.status = "pending"

    task.save()


def cascade_status_update(task):
    """
    Updates all tasks that depend on the given task.
    """

    dependents = TaskDependency.objects.filter(depends_on=task)

    for dep in dependents:
        update_task_status(dep.task)
