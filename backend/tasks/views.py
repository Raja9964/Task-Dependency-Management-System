from django.db import transaction
from rest_framework import status, viewsets
from rest_framework.decorators import action, api_view
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

from . import services
from .models import Task, TaskDependency
from .serializers import DependencyInputSerializer, TaskSerializer


@api_view(["GET"])
def health(request):
    return Response({"status": "ok"})


@api_view(["GET"])
def graph(request):
    nodes = list(Task.objects.values("id", "title", "status"))
    edges = [
        {"task": task_id, "depends_on": depends_on_id}
        for task_id, depends_on_id in TaskDependency.objects.values_list("task_id", "depends_on_id")
    ]
    return Response({"nodes": nodes, "edges": edges})


class TaskViewSet(viewsets.ModelViewSet):
    queryset = Task.objects.prefetch_related("dependencies", "dependents")
    serializer_class = TaskSerializer

    def perform_update(self, serializer):
        previous_status = serializer.instance.status
        with transaction.atomic():
            task = serializer.save()
            if task.status != previous_status:
                services.propagate_status(task)
        # Propagation can re-derive this task too (e.g. reopened while a dependency is unfinished).
        task.refresh_from_db(fields=["status", "updated_at"])

    def perform_destroy(self, instance):
        services.delete_task(instance)

    @action(detail=True, methods=["post"], url_path="dependencies")
    def add_dependency(self, request, pk=None):
        task = self.get_object()
        payload = DependencyInputSerializer(data=request.data)
        payload.is_valid(raise_exception=True)

        try:
            services.add_dependency(task, payload.validated_data["depends_on_id"])
        except services.CycleError as exc:
            return Response(
                {
                    "detail": str(exc),
                    "cycle": [{"id": t.id, "title": t.title} for t in exc.path],
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        except services.DuplicateDependency as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)

        return Response(self.get_serializer(self.get_object()).data, status=status.HTTP_201_CREATED)

    @action(
        detail=True,
        methods=["delete"],
        url_path=r"dependencies/(?P<depends_on_id>\d+)",
    )
    def remove_dependency(self, request, pk=None, depends_on_id=None):
        task = self.get_object()
        if not services.remove_dependency(task, int(depends_on_id)):
            raise NotFound(f'"{task}" does not depend on task {depends_on_id}.')
        return Response(status=status.HTTP_204_NO_CONTENT)
