from itertools import pairwise

from django.test import SimpleTestCase, TestCase

from tasks.models import Task
from tasks.services import (
    InvalidStatusChange,
    add_dependency,
    check_status_change,
    delete_task,
    derive_status,
    propagate_status,
    refresh_statuses,
    remove_dependency,
)

from .factories import link, make_task

S = Task.Status


class DeriveStatusTests(SimpleTestCase):
    def test_completed_is_never_downgraded(self):
        self.assertEqual(derive_status(S.COMPLETED, [S.PENDING, S.BLOCKED]), S.COMPLETED)

    def test_any_unfinished_dependency_blocks(self):
        for current in (S.PENDING, S.IN_PROGRESS, S.BLOCKED):
            with self.subTest(current=current):
                self.assertEqual(derive_status(current, [S.COMPLETED, S.IN_PROGRESS]), S.BLOCKED)

    def test_blocked_task_becomes_pending_when_dependencies_finish(self):
        self.assertEqual(derive_status(S.BLOCKED, [S.COMPLETED, S.COMPLETED]), S.PENDING)
        self.assertEqual(derive_status(S.BLOCKED, []), S.PENDING)

    def test_unblocked_tasks_keep_their_status(self):
        self.assertEqual(derive_status(S.IN_PROGRESS, [S.COMPLETED]), S.IN_PROGRESS)
        self.assertEqual(derive_status(S.PENDING, []), S.PENDING)


class CheckStatusChangeTests(TestCase):
    def setUp(self):
        self.prereq = make_task("Prereq")
        self.task = make_task("Task")
        add_dependency(self.task, self.prereq)
        self.task.refresh_from_db()

    def test_blocked_cannot_be_set_by_hand(self):
        with self.assertRaises(InvalidStatusChange):
            check_status_change(self.prereq, S.BLOCKED)
        with self.assertRaises(InvalidStatusChange):
            check_status_change(None, S.BLOCKED)

    def test_cannot_start_or_finish_with_unfinished_dependencies(self):
        for new_status in (S.IN_PROGRESS, S.COMPLETED):
            with self.subTest(new_status=new_status):
                with self.assertRaisesMessage(InvalidStatusChange, "Prereq"):
                    check_status_change(self.task, new_status)

    def test_unchanged_status_is_always_allowed(self):
        self.assertEqual(self.task.status, S.BLOCKED)
        check_status_change(self.task, S.BLOCKED)

    def test_allowed_once_dependencies_are_completed(self):
        self.prereq.status = S.COMPLETED
        self.prereq.save()
        check_status_change(self.task, S.COMPLETED)


class StatusCascadeTests(TestCase):
    def status_of(self, task):
        task.refresh_from_db(fields=["status"])
        return task.status

    def set_status(self, task, status):
        task.status = status
        task.save()
        propagate_status(task)

    def test_new_dependency_on_unfinished_task_blocks(self):
        a, b = make_task("A"), make_task("B", S.IN_PROGRESS)
        add_dependency(b, a)
        self.assertEqual(self.status_of(b), S.BLOCKED)

    def test_new_dependency_does_not_downgrade_completed_task(self):
        a, b = make_task("A"), make_task("B", S.COMPLETED)
        add_dependency(b, a)
        self.assertEqual(self.status_of(b), S.COMPLETED)

    def test_task_unblocks_only_when_every_dependency_is_completed(self):
        a, b, c = make_task("A"), make_task("B"), make_task("C")
        add_dependency(c, a)
        add_dependency(c, b)

        self.set_status(a, S.COMPLETED)
        self.assertEqual(self.status_of(c), S.BLOCKED)

        self.set_status(b, S.COMPLETED)
        self.assertEqual(self.status_of(c), S.PENDING)

    def test_reopening_a_task_blocks_unfinished_dependents_only(self):
        a = make_task("A", S.COMPLETED)
        working, done = make_task("Working", S.IN_PROGRESS), make_task("Done", S.COMPLETED)
        add_dependency(working, a)
        add_dependency(done, a)

        self.set_status(a, S.PENDING)

        self.assertEqual(self.status_of(working), S.BLOCKED)
        self.assertEqual(self.status_of(done), S.COMPLETED)

    def test_cascade_follows_a_chain(self):
        a, b, c = make_task("A"), make_task("B"), make_task("C")
        add_dependency(b, a)
        add_dependency(c, b)
        self.assertEqual([self.status_of(b), self.status_of(c)], [S.BLOCKED, S.BLOCKED])

        self.set_status(a, S.COMPLETED)
        self.assertEqual([self.status_of(b), self.status_of(c)], [S.PENDING, S.BLOCKED])

        self.set_status(b, S.COMPLETED)
        self.assertEqual(self.status_of(c), S.PENDING)

    def test_removing_dependency_unblocks(self):
        a, b = make_task("A"), make_task("B")
        add_dependency(b, a)
        self.assertTrue(remove_dependency(b, a.pk))
        self.assertEqual(self.status_of(b), S.PENDING)

    def test_removing_missing_dependency_is_a_no_op(self):
        a, b = make_task("A"), make_task("B")
        self.assertFalse(remove_dependency(b, a.pk))

    def test_deleting_prerequisite_unblocks_dependents(self):
        a, b = make_task("A"), make_task("B")
        add_dependency(b, a)
        delete_task(a)
        self.assertEqual(self.status_of(b), S.PENDING)

    def test_refresh_repairs_the_whole_downstream_chain(self):
        # Statuses written directly to the table get fixed transitively.
        root = make_task("Root")
        chain = [make_task(f"Step {i}", S.IN_PROGRESS) for i in range(4)]
        link(chain[0], root)
        for upstream, downstream in pairwise(chain):
            link(downstream, upstream)

        refresh_statuses([chain[0].pk])

        self.assertEqual([self.status_of(t) for t in chain], [S.BLOCKED] * 4)

    def test_refresh_stops_at_completed_tasks(self):
        root = make_task("Root")
        middle = make_task("Middle", S.COMPLETED)
        leaf = make_task("Leaf", S.IN_PROGRESS)
        link(middle, root)
        link(leaf, middle)

        refresh_statuses([middle.pk])

        self.assertEqual(self.status_of(middle), S.COMPLETED)
        self.assertEqual(self.status_of(leaf), S.IN_PROGRESS)
