from tasks.models import Task, TaskDependency


def make_task(title, status=Task.Status.PENDING):
    return Task.objects.create(title=title, status=status)


def link(task, depends_on):
    # Inserts the edge directly, skipping cycle checks and status updates.
    return TaskDependency.objects.create(task=task, depends_on=depends_on)
