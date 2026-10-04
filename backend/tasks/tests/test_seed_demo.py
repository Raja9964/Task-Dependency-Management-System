from io import StringIO

from django.core.management import CommandError, call_command
from django.test import TestCase

from tasks.models import Task
from tasks.services import unfinished_dependencies

S = Task.Status


class SeedDemoTests(TestCase):
    def seed(self, *args):
        call_command("seed_demo", *args, stdout=StringIO())

    def test_seeds_a_consistent_graph(self):
        self.seed()

        self.assertEqual(Task.objects.count(), 12)
        for task in Task.objects.exclude(status=S.COMPLETED):
            blocked = unfinished_dependencies(task).exists()
            self.assertEqual(task.status == S.BLOCKED, blocked, task.title)
        self.assertEqual(
            set(Task.objects.values_list("status", flat=True)),
            {S.PENDING, S.IN_PROGRESS, S.COMPLETED, S.BLOCKED},
        )

    def test_refuses_to_overwrite_without_reset(self):
        self.seed()
        with self.assertRaises(CommandError):
            self.seed()
        self.seed("--reset")
        self.assertEqual(Task.objects.count(), 12)
