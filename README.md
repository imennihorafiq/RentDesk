# [Project Name] — Veritabanı Lab 2627

A full-stack PostgreSQL web application built with **React**, **Node.js (Express)**, and **raw SQL** for the Database Lab 2627 course project.

## Tech Stack
- **Database:** PostgreSQL
- **Backend:** Node.js, Express, `pg` (node-postgres)
- **Frontend:** React (Vite), Tailwind CSS

## Project Requirements Checklist
| # | Requirement | Implemented With |
|---|-------------|------------------|
| 1 | ≥ 4 tables, ≥ 10 rows each | `database/schema.sql` & `database/seed.sql` |
| 2 | Primary Key & Foreign Key constraints | All related tables |
| 3 | Delete & number (`CHECK`) constraints | `ON DELETE RESTRICT/CASCADE` & `CHECK (...)` |
| 4 | UI `INSERT`, `UPDATE`, `DELETE` | Management pages |
| 5 | Parameterized query from UI | Filter / Search panel |
| 6 | At least 1 `VIEW` | Dashboard / Summary page |
| 7 | `INDEX`-backed search | Indexed search bar (`EXPLAIN` ready) |
| 8 | At least 1 `SEQUENCE` | Auto-generated column on `INSERT` |
| 9 | `UNION` / `INTERSECT` / `EXCEPT` | Reports page |
| 10 | Aggregate functions + `HAVING` | Analytics / Reports page |
| 11 | 3 SQL Functions (1 with `RECORD` + `CURSOR`) | Interactive Functions panel |
| 12 | 2 Triggers with UI notification messages | `RAISE NOTICE` captured & displayed via toast |
| 13 | ≥ 2 user roles (`admin`, `user`) | Role-based login & protected routes |

## Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) (v18+)
- [PostgreSQL](https://www.postgresql.org/) (v14+)

### 1. Database Setup
Create a PostgreSQL database and run the schema and seed scripts:

```bash
createdb project_db
psql -d project_db -f database/schema.sql
psql -d project_db -f database/seed.sql
```

### 2. Backend Setup
```bash
cd backend
npm install
cp .env.example .env   # Update DB credentials and JWT secret
npm run dev
```

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`).

## Demo Accounts
| Role | Username | Password | Permissions |
|------|----------|----------|-------------|
| `admin` | `admin` | `admin123` | Full CRUD, reports, SQL functions, trigger actions |
| `user` | `user` | `user123` | View, search, and standard user operations |

> **Note:** Default passwords are for local lab demonstration only.

## Project Structure
```text
├── database/       # .sql schema, triggers, functions, views, seed data
├── backend/        # Express REST API connecting to PostgreSQL
├── frontend/       # React web interface
└── docs/           # ER diagram and report assets
```

## Course Submission Files
- Source code (`backend/`, `frontend/`)
- PostgreSQL script (`database/schema.sql`, `database/seed.sql`)
- PDF Project Report (ER diagram, table screenshots, SQL code blocks)