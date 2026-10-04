from django.db import migrations, models


def remove_invalid_dependencies(apps, schema_editor):
    # Older versions allowed duplicate rows; keep the oldest of each pair.
    TaskDependency = apps.get_model("tasks", "TaskDependency")
    TaskDependency.objects.filter(task_id=models.F("depends_on_id")).delete()
    seen = set()
    for dep in TaskDependency.objects.order_by("id").only("id", "task_id", "depends_on_id"):
        key = (dep.task_id, dep.depends_on_id)
        if key in seen:
            dep.delete()
        else:
            seen.add(key)


class Migration(migrations.Migration):

    dependencies = [
        ("tasks", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(remove_invalid_dependencies, migrations.RunPython.noop),
        migrations.AlterModelOptions(
            name="task",
            options={"ordering": ["id"]},
        ),
        migrations.AlterModelOptions(
            name="taskdependency",
            options={"verbose_name_plural": "task dependencies"},
        ),
        migrations.AddConstraint(
            model_name="taskdependency",
            constraint=models.UniqueConstraint(
                fields=("task", "depends_on"), name="unique_task_dependency"
            ),
        ),
        migrations.AddConstraint(
            model_name="taskdependency",
            constraint=models.CheckConstraint(
                condition=models.Q(("task", models.F("depends_on")), _negated=True),
                name="task_cannot_depend_on_itself",
            ),
        ),
    ]
