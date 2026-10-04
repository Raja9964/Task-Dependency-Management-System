from itertools import pairwise

from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from tasks.models import Task, TaskDependency
from tasks.services import add_dependency

from .factories import make_task

S = Task.Status


def task_url(task_id):
    return f"/api/tasks/{task_id}/"


def dependencies_url(task_id):
    return f"/api/tasks/{task_id}/dependencies/"


class HealthTests(APITestCase):
    def test_health(self):
        response = self.client.get(reverse("health"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json(), {"status": "ok"})


class TaskCrudTests(APITestCase):
    def test_list_includes_dependency_ids(self):
        a, b, c = make_task("A"), make_task("B"), make_task("C")
        add_dependency(c, a)
        add_dependency(c, b)

        with self.assertNumQueries(3):
            response = self.client.get("/api/tasks/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        by_title = {t["title"]: t for t in response.json()}
        self.assertEqual(sorted(by_title["C"]["dependencies"]), [a.id, b.id])
        self.assertEqual(by_title["A"]["dependents"], [c.id])
        self.assertEqual(by_title["C"]["status"], S.BLOCKED)

    def test_create(self):
        response = self.client.post(
            "/api/tasks/", {"title": "Write docs", "description": "README"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.json()["status"], S.PENDING)
        self.assertEqual(response.json()["dependencies"], [])
        self.assertTrue(Task.objects.filter(title="Write docs").exists())

    def test_create_requires_title(self):
        response = self.client.post("/api/tasks/", {"title": "  "}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("title", response.json())

    def test_create_rejects_unknown_and_blocked_status(self):
        for value in ("done", S.BLOCKED):
            with self.subTest(status=value):
                response = self.client.post(
                    "/api/tasks/", {"title": "X", "status": value}, format="json"
                )
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertIn("status", response.json())

    def test_retrieve(self):
        task = make_task("A")
        response = self.client.get(task_url(task.id))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["title"], "A")

    def test_missing_or_malformed_id_returns_404(self):
        for task_id in (999, "abc"):
            with self.subTest(task_id=task_id):
                self.assertEqual(
                    self.client.get(task_url(task_id)).status_code, status.HTTP_404_NOT_FOUND
                )
                self.assertEqual(
                    self.client.patch(task_url(task_id), {}, format="json").status_code,
                    status.HTTP_404_NOT_FOUND,
                )
                self.assertEqual(
                    self.client.delete(task_url(task_id)).status_code, status.HTTP_404_NOT_FOUND
                )

    def test_put_replaces_fields(self):
        task = make_task("Old")
        response = self.client.put(
            task_url(task.id),
            {"title": "New", "description": "Updated", "status": S.IN_PROGRESS},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        task.refresh_from_db()
        self.assertEqual(
            (task.title, task.description, task.status), ("New", "Updated", S.IN_PROGRESS)
        )

    def test_put_requires_title(self):
        task = make_task("Old")
        response = self.client.put(task_url(task.id), {"description": "x"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_completing_a_task_unblocks_dependents(self):
        a, b = make_task("A"), make_task("B")
        add_dependency(b, a)

        response = self.client.patch(task_url(a.id), {"status": S.COMPLETED}, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        b.refresh_from_db()
        self.assertEqual(b.status, S.PENDING)

    def test_cannot_complete_task_with_unfinished_dependencies(self):
        a, b = make_task("Migrate schema"), make_task("Deploy")
        add_dependency(b, a)

        response = self.client.patch(task_url(b.id), {"status": S.COMPLETED}, format="json")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Migrate schema", response.json()["status"][0])

    def test_reopening_returns_re_derived_status(self):
        a, b = make_task("A"), make_task("B", S.COMPLETED)
        add_dependency(b, a)

        response = self.client.patch(task_url(b.id), {"status": S.PENDING}, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["status"], S.BLOCKED)

    def test_editing_title_of_blocked_task_keeps_status(self):
        a, b = make_task("A"), make_task("B")
        add_dependency(b, a)
        response = self.client.patch(
            task_url(b.id), {"title": "B2", "status": S.BLOCKED}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["status"], S.BLOCKED)

    def test_delete_unblocks_dependents(self):
        a, b = make_task("A"), make_task("B")
        add_dependency(b, a)

        response = self.client.delete(task_url(a.id))

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Task.objects.filter(pk=a.id).exists())
        b.refresh_from_db()
        self.assertEqual(b.status, S.PENDING)
        self.assertEqual(b.dependencies.count(), 0)


class AddDependencyApiTests(APITestCase):
    def setUp(self):
        self.a = make_task("Extract")
        self.b = make_task("Transform")
        self.c = make_task("Load")

    def post(self, task_id, payload):
        return self.client.post(dependencies_url(task_id), payload, format="json")

    def test_add_dependency(self):
        response = self.post(self.b.id, {"depends_on_id": self.a.id})

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        body = response.json()
        self.assertEqual(body["dependencies"], [self.a.id])
        self.assertEqual(body["status"], S.BLOCKED)

    def test_payload_validation(self):
        cases = [{}, {"depends_on_id": "abc"}, {"depends_on_id": 999}, {"depends_on_id": None}]
        for payload in cases:
            with self.subTest(payload=payload):
                response = self.post(self.b.id, payload)
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertIn("depends_on_id", response.json())

    def test_unknown_task_returns_404(self):
        for task_id in (999, "abc"):
            with self.subTest(task_id=task_id):
                response = self.post(task_id, {"depends_on_id": self.a.id})
                self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_duplicate_returns_409(self):
        self.post(self.b.id, {"depends_on_id": self.a.id})
        response = self.post(self.b.id, {"depends_on_id": self.a.id})

        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(TaskDependency.objects.filter(task=self.b).count(), 1)

    def test_self_dependency_is_rejected(self):
        response = self.post(self.a.id, {"depends_on_id": self.a.id})

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual([n["id"] for n in response.json()["cycle"]], [self.a.id, self.a.id])

    def test_cycle_returns_closed_path_with_titles(self):
        self.post(self.b.id, {"depends_on_id": self.a.id})
        self.post(self.c.id, {"depends_on_id": self.b.id})

        response = self.post(self.a.id, {"depends_on_id": self.c.id})

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        body = response.json()
        self.assertEqual(
            [n["title"] for n in body["cycle"]], ["Extract", "Load", "Transform", "Extract"]
        )
        self.assertIn("Extract → Load → Transform → Extract", body["detail"])
        self.assertFalse(TaskDependency.objects.filter(task=self.a).exists())


class RemoveDependencyApiTests(APITestCase):
    def setUp(self):
        self.a = make_task("A")
        self.b = make_task("B")
        add_dependency(self.b, self.a)

    def test_remove_dependency(self):
        response = self.client.delete(f"{dependencies_url(self.b.id)}{self.a.id}/")

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(TaskDependency.objects.exists())
        self.b.refresh_from_db()
        self.assertEqual(self.b.status, S.PENDING)

    def test_remove_missing_dependency_returns_404(self):
        response = self.client.delete(f"{dependencies_url(self.a.id)}{self.b.id}/")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_malformed_ids_return_404(self):
        for url in (
            f"{dependencies_url(self.b.id)}abc/",
            f"{dependencies_url(999)}{self.a.id}/",
            f"{dependencies_url('abc')}{self.a.id}/",
        ):
            with self.subTest(url=url):
                self.assertEqual(self.client.delete(url).status_code, status.HTTP_404_NOT_FOUND)


class GraphApiTests(APITestCase):
    def test_graph_uses_constant_queries(self):
        tasks = [make_task(f"T{i}") for i in range(5)]
        for upstream, downstream in pairwise(tasks):
            add_dependency(downstream, upstream)

        with self.assertNumQueries(2):
            response = self.client.get(reverse("graph"))

        body = response.json()
        self.assertEqual(len(body["nodes"]), 5)
        self.assertIn({"task": tasks[1].id, "depends_on": tasks[0].id}, body["edges"])
        self.assertEqual(set(body["nodes"][0]), {"id", "title", "status"})
