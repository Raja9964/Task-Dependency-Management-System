from django.urls import path
from .views import (
    health,
    add_dependency,
    task_list_create,
    task_detail,
    graph_data,
    update_task_status_view,
)
urlpatterns = [
    path("health/", health),
    path("tasks/", task_list_create),
    path("tasks/<int:task_id>/", task_detail),
    path("tasks/<int:task_id>/dependencies/", add_dependency),
    path("graph/", graph_data),
    path("tasks/<int:task_id>/status/", update_task_status_view),

]
