from django.contrib import admin

from .models import Task, TaskDependency


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ["id", "title", "status", "updated_at"]
    list_filter = ["status"]
    search_fields = ["title", "description"]


@admin.register(TaskDependency)
class TaskDependencyAdmin(admin.ModelAdmin):
    list_display = ["id", "task", "depends_on", "created_at"]
    list_select_related = ["task", "depends_on"]
