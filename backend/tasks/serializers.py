from rest_framework import serializers

from .models import Task
from .services import InvalidStatusChange, check_status_change


class TaskSerializer(serializers.ModelSerializer):
    dependencies = serializers.SerializerMethodField()
    dependents = serializers.SerializerMethodField()

    class Meta:
        model = Task
        fields = [
            "id",
            "title",
            "description",
            "status",
            "dependencies",
            "dependents",
            "created_at",
            "updated_at",
        ]

    def get_dependencies(self, task):
        return [dep.depends_on_id for dep in task.dependencies.all()]

    def get_dependents(self, task):
        return [dep.task_id for dep in task.dependents.all()]

    def validate_status(self, value):
        try:
            check_status_change(self.instance, value)
        except InvalidStatusChange as exc:
            raise serializers.ValidationError(str(exc)) from None
        return value


class DependencyInputSerializer(serializers.Serializer):
    depends_on_id = serializers.PrimaryKeyRelatedField(queryset=Task.objects.all())
