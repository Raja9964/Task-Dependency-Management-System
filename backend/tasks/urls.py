from django.urls import path
from rest_framework.routers import SimpleRouter

from .views import TaskViewSet, graph, health

router = SimpleRouter()
router.register("tasks", TaskViewSet, basename="task")

urlpatterns = [
    path("health/", health, name="health"),
    path("graph/", graph, name="graph"),
    *router.urls,
]
