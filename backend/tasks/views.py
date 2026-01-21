from django.http import JsonResponse
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status

from .models import Task, TaskDependency
from .services import detect_cycle


def health(request):
    return JsonResponse({"status": "Backend is running"})


@api_view(["POST"])
def add_dependency(request, task_id):
    depends_on_id = request.data.get("depends_on_id")

    if not depends_on_id:
        return Response(
            {"error": "depends_on_id is required"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    task = Task.objects.get(id=task_id)
    depends_on_task = Task.objects.get(id=depends_on_id)

    # Circular dependency check
    has_cycle, path = detect_cycle(depends_on_task, task)
    if has_cycle:
        return Response(
            {
                "error": "Circular dependency detected",
                "path": path,
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    TaskDependency.objects.create(
    task=task, depends_on=depends_on_task
    )

    # Update task status after adding dependency
    from .services import update_task_status
    update_task_status(task)

    return Response(
    {"message": "Dependency added successfully"},
    status=status.HTTP_201_CREATED,
    )
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status

from .models import Task
from .serializers import TaskSerializer
from .services import cascade_status_update


@api_view(["GET", "POST"])
def task_list_create(request):
    """
    GET  -> List all tasks
    POST -> Create a new task
    """

    if request.method == "GET":
        tasks = Task.objects.all().order_by("id")
        serializer = TaskSerializer(tasks, many=True)
        return Response(serializer.data)

    if request.method == "POST":
        serializer = TaskSerializer(data=request.data)
        if serializer.is_valid():
            task = serializer.save()
            return Response(serializer.data, status=status.HTTP_201_CREATED)

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(["GET", "PUT", "DELETE"])
def task_detail(request, task_id):
    """
    GET    -> Get task by id
    PUT    -> Update task
    DELETE -> Delete task
    """

    try:
        task = Task.objects.get(id=task_id)
    except Task.DoesNotExist:
        return Response(
            {"error": "Task not found"},
            status=status.HTTP_404_NOT_FOUND,
        )

    if request.method == "GET":
        serializer = TaskSerializer(task)
        return Response(serializer.data)

    if request.method == "PUT":
        serializer = TaskSerializer(task, data=request.data, partial=True)
        if serializer.is_valid():
            updated_task = serializer.save()

            # If task is marked completed → cascade update
            if updated_task.status == "completed":
                cascade_status_update(updated_task)

            return Response(serializer.data)

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    if request.method == "DELETE":
        task.delete()
        return Response(
            {"message": "Task deleted successfully"},
            status=status.HTTP_204_NO_CONTENT,
        )
from rest_framework.decorators import api_view
from rest_framework.response import Response
from .models import Task, TaskDependency


@api_view(["GET"])
def graph_data(request):
    tasks = Task.objects.all()
    dependencies = TaskDependency.objects.all()

    return Response({
        "tasks": [
            {
                "id": t.id,
                "title": t.title,
                "status": t.status,
            }
            for t in tasks
        ],
        "dependencies": [
            {
                "from": d.task.id,
                "to": d.depends_on.id,
            }
            for d in dependencies
        ],
    })

from rest_framework.decorators import api_view
from rest_framework.response import Response
from .models import Task
from .services import cascade_status_update

@api_view(["PATCH"])
def update_task_status_view(request, task_id):
    try:
        task = Task.objects.get(id=task_id)
    except Task.DoesNotExist:
        return Response({"error": "Task not found"}, status=404)

    new_status = request.data.get("status")
    if new_status not in ["pending", "in_progress", "completed", "blocked"]:
        return Response({"error": "Invalid status"}, status=400)

    task.status = new_status
    task.save()

    cascade_status_update(task)

    return Response({"status": "updated"})
