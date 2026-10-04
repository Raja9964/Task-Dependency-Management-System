import type { TaskStatus } from '../types'
import { type Db, type TaskRow, emptyDb, insertTask } from './db'
import { addDependency } from './services'

interface DemoTask {
  key: string
  title: string
  description: string
  status: TaskStatus
  dependsOn: string[]
}

// The same project that `python manage.py seed_demo` loads.
const DEMO_TASKS: DemoTask[] = [
  {
    key: 'warehouse',
    title: 'Provision cloud warehouse',
    description: 'Create the analytics project, service accounts and RBAC roles.',
    status: 'completed',
    dependsOn: [],
  },
  {
    key: 'contracts',
    title: 'Define source data contracts',
    description: 'Agree on schemas and SLAs with the orders and marketing teams.',
    status: 'completed',
    dependsOn: [],
  },
  {
    key: 'cdc',
    title: 'Build CDC ingestion for orders DB',
    description: 'Debezium connector streaming the orders database into raw tables.',
    status: 'completed',
    dependsOn: ['warehouse', 'contracts'],
  },
  {
    key: 'events',
    title: 'Stream marketing events',
    description: 'Land clickstream and campaign events from Kafka every five minutes.',
    status: 'in_progress',
    dependsOn: ['warehouse', 'contracts'],
  },
  {
    key: 'staging',
    title: 'Model staging layer in dbt',
    description: 'Typed, deduplicated staging models with documented grain.',
    status: 'in_progress',
    dependsOn: ['cdc'],
  },
  {
    key: 'costs',
    title: 'Set up warehouse cost alerts',
    description: 'Budget alerts and a weekly slot-usage report.',
    status: 'pending',
    dependsOn: ['warehouse'],
  },
  {
    key: 'catalog',
    title: 'Publish data catalog entries',
    description: 'Owners, descriptions and PII tags for every source table.',
    status: 'pending',
    dependsOn: ['contracts'],
  },
  {
    key: 'quality',
    title: 'Add data quality checks',
    description: 'Freshness, uniqueness and referential tests on staging models.',
    status: 'pending',
    dependsOn: ['staging'],
  },
  {
    key: 'airflow',
    title: 'Orchestrate pipelines in Airflow',
    description: 'One DAG per domain with retries, SLAs and alerting.',
    status: 'pending',
    dependsOn: ['cdc', 'events'],
  },
  {
    key: 'backfill',
    title: 'Backfill three years of history',
    description: 'Replay historical orders through the new models in monthly batches.',
    status: 'pending',
    dependsOn: ['staging', 'airflow'],
  },
  {
    key: 'dashboard',
    title: 'Build customer 360 dashboard',
    description: 'Retention, LTV and channel attribution for the growth team.',
    status: 'pending',
    dependsOn: ['quality', 'backfill'],
  },
  {
    key: 'launch',
    title: 'Launch review with stakeholders',
    description: 'Walk through metrics definitions and sign off on go-live.',
    status: 'pending',
    dependsOn: ['dashboard', 'costs'],
  },
]

export function seedDemo(): Db {
  const db = emptyDb()
  const tasks = new Map<string, TaskRow>()
  for (const { key, title, description, status } of DEMO_TASKS) {
    tasks.set(key, insertTask(db, { title, description, status }))
  }
  for (const { key, dependsOn } of DEMO_TASKS) {
    for (const upstream of dependsOn) addDependency(db, tasks.get(key)!, tasks.get(upstream)!)
  }
  return db
}
