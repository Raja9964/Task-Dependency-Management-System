from django.test import TestCase

from tasks.services import CycleError, add_dependency, find_cycle

from .factories import link, make_task


class FindCycleTests(TestCase):
    def setUp(self):
        self.a = make_task("A")
        self.b = make_task("B")
        self.c = make_task("C")

    def test_self_dependency_is_a_cycle(self):
        self.assertEqual(find_cycle(self.a.pk, self.a.pk), [self.a.pk, self.a.pk])

    def test_direct_cycle(self):
        link(self.b, self.a)
        self.assertEqual(find_cycle(self.a.pk, self.b.pk), [self.a.pk, self.b.pk, self.a.pk])

    def test_indirect_cycle_returns_closed_path(self):
        link(self.c, self.b)
        link(self.b, self.a)
        self.assertEqual(
            find_cycle(self.a.pk, self.c.pk),
            [self.a.pk, self.c.pk, self.b.pk, self.a.pk],
        )

    def test_no_cycle_for_independent_tasks(self):
        self.assertIsNone(find_cycle(self.a.pk, self.b.pk))

    def test_redundant_edge_along_existing_chain_is_not_a_cycle(self):
        link(self.c, self.b)
        link(self.b, self.a)
        self.assertIsNone(find_cycle(self.c.pk, self.a.pk))

    def test_diamond_is_not_a_cycle(self):
        d = make_task("D")
        link(self.b, self.a)
        link(self.c, self.a)
        link(d, self.b)
        self.assertIsNone(find_cycle(d.pk, self.c.pk))

    def test_shortest_cycle_is_reported(self):
        d = make_task("D")
        link(self.b, self.a)
        link(self.c, self.b)
        link(d, self.c)
        link(d, self.a)
        self.assertEqual(find_cycle(self.a.pk, d.pk), [self.a.pk, d.pk, self.a.pk])


class AddDependencyCycleTests(TestCase):
    def test_rejected_dependency_carries_task_path(self):
        design, build, ship = make_task("Design"), make_task("Build"), make_task("Ship")
        add_dependency(build, design)
        add_dependency(ship, build)

        with self.assertRaises(CycleError) as ctx:
            add_dependency(design, ship)

        self.assertEqual(
            [t.title for t in ctx.exception.path], ["Design", "Ship", "Build", "Design"]
        )
        self.assertIn("Design → Ship → Build → Design", str(ctx.exception))
        self.assertFalse(design.dependencies.exists())
