from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from tasks.models import Task
from tasks.services import add_dependency

S = Task.Status

# (key, title, description, status, depends on)
DEMO_TASKS = [
    (
        "warehouse",
        "Provision cloud warehouse",
        "Create the analytics project, service accounts and RBAC roles.",
        S.COMPLETED,
        [],
    ),
    (
        "contracts",
        "Define source data contracts",
        "Agree on schemas and SLAs with the orders and marketing teams.",
        S.COMPLETED,
        [],
    ),
    (
        "cdc",
        "Build CDC ingestion for orders DB",
        "Debezium connector streaming the orders database into raw tables.",
        S.COMPLETED,
        ["warehouse", "contracts"],
    ),
    (
        "events",
        "Stream marketing events",
        "Land clickstream and campaign events from Kafka every five minutes.",
        S.IN_PROGRESS,
        ["warehouse", "contracts"],
    ),
    (
        "staging",
        "Model staging layer in dbt",
        "Typed, deduplicated staging models with documented grain.",
        S.IN_PROGRESS,
        ["cdc"],
    ),
    (
        "costs",
        "Set up warehouse cost alerts",
        "Budget alerts and a weekly slot-usage report.",
        S.PENDING,
        ["warehouse"],
    ),
    (
        "catalog",
        "Publish data catalog entries",
        "Owners, descriptions and PII tags for every source table.",
        S.PENDING,
        ["contracts"],
    ),
    (
        "quality",
        "Add data quality checks",
        "Freshness, uniqueness and referential tests on staging models.",
        S.PENDING,
        ["staging"],
    ),
    (
        "airflow",
        "Orchestrate pipelines in Airflow",
        "One DAG per domain with retries, SLAs and alerting.",
        S.PENDING,
        ["cdc", "events"],
    ),
    (
        "backfill",
        "Backfill three years of history",
        "Replay historical orders through the new models in monthly batches.",
        S.PENDING,
        ["staging", "airflow"],
    ),
    (
        "dashboard",
        "Build customer 360 dashboard",
        "Retention, LTV and channel attribution for the growth team.",
        S.PENDING,
        ["quality", "backfill"],
    ),
    (
        "launch",
        "Launch review with stakeholders",
        "Walk through metrics definitions and sign off on go-live.",
        S.PENDING,
        ["dashboard", "costs"],
    ),
]


class Command(BaseCommand):
    help = "Load a small demo project so the UI has something to show."

    def add_arguments(self, parser):
        parser.add_argument(
            "--reset", action="store_true", help="Delete all existing tasks before seeding."
        )

    @transaction.atomic
    def handle(self, *args, reset=False, **options):
        if Task.objects.exists():
            if not reset:
                raise CommandError("Tasks already exist; pass --reset to replace them.")
            Task.objects.all().delete()

        tasks = {}
        for key, title, description, status, _ in DEMO_TASKS:
            tasks[key] = Task.objects.create(title=title, description=description, status=status)

        for key, *_, depends_on in DEMO_TASKS:
            for upstream in depends_on:
                add_dependency(tasks[key], tasks[upstream])

        self.stdout.write(self.style.SUCCESS(f"Seeded {len(tasks)} demo tasks."))
