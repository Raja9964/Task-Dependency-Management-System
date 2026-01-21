# Task-Dependency-Management-System
Task dependency manager with circular dependency detection and graph visualization.

A full-stack task dependency management system built with **Django** and **React**, designed to manage tasks with dependencies, automatically detect circular dependencies, update task statuses, and visualize relationships using a dependency graph.

---

##  Features

- Create, view, update, and delete tasks
- Add dependencies between tasks
- Detect and prevent circular dependencies using DFS
- Automatically update task status based on dependency completion
- Visualize task dependencies as an interactive graph
- Clean and simple UI built with React and Tailwind CSS
- RESTful API backend built with Django REST Framework
- Data persistence using MySQL
- Admin panel for backend data inspection

---

##  Tech Stack

### Backend
- Python
- Django
- Django REST Framework
- MySQL

### Frontend
- React (Functional Components + Hooks)
- Tailwind CSS
- HTML5 / CSS3
- JavaScript (ES6+)

---

## Project Structure

```text
task-dependency-management-system/
├── backend/
│   ├── backend/
│   │   ├── settings.py
│   │   ├── urls.py
│   │   └── wsgi.py
│   ├── tasks/
│   │   ├── models.py
│   │   ├── views.py
│   │   ├── services.py
│   │   ├── urls.py
│   │   └── migrations/
│   └── manage.py
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── TaskList.js
│   │   │   ├── DependencyForm.js
│   │   │   └── DependencyGraph.js
│   │   └── App.js
│   └── package.json
│
├── README.md
└── DECISIONS.md
```


---

##  Setup Instructions

### Prerequisites
- Python 3.10+
- Node.js (LTS)
- MySQL
- Git

---

###  Backend Setup

```bash
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt


Configure MySQL in settings.py, then run:
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver

Backend runs at:
http://127.0.0.1:8000

Health check:
http://127.0.0.1:8000/api/health/

Frontend Setup
cd frontend
npm install
npm start

Frontend runs at:
http://localhost:3000

Django Admin
Access admin panel at:
http://127.0.0.1:8000/admin/

Use the superuser credentials created earlier to:

View tasks
Inspect dependencies
Debug backend data

Data Flow Overview

Frontend sends API requests to Django backend
Django validates logic (including cycle detection)
Data is stored in MySQL
Frontend fetches updated data and re-renders UI
Dependency graph reflects latest task relationships

Circular Dependency Detection
Implemented using Depth-First Search (DFS)
When adding a dependency, backend checks if it creates a cycle
If a cycle is detected, the request is rejected with the exact cycle path
Example:
A → B → C → A

Dependency Graph

Built without external graph libraries
Uses SVG/Canvas rendering
Nodes represent tasks
Edges represent dependencies
Node colors indicate task status:
Pending (gray)
In Progress (blue)
Completed (green)
