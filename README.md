# 🚀 ITS-SQL — Interactive Tutoring System for SQL

A modern, full-stack SQL learning platform equipped with **highly strict automated grading**, **role-based access control**, and **analytics dashboards**. Built specifically to handle rigorous practical database courses, featuring a fully disconnected client-side grading fallback and a secure server-side sandbox.

---

## 🏗️ Architecture Overview

The system runs on a highly decoupled architecture utilizing API communication. The grading engine employs a dual-layered system: a fast client-side evaluator using `DuckDB-WASM`, paired with a highly strict AST Validator and Sandbox execution environment on the Backend.

```text
┌─────────────────────────────────┐          ┌───────────────────────────────────┐
│        📱 Frontend (Client)     │          │        ⚙️ Backend (Server)        │
│    React 18 + Vite + Tailwind   │          │     FastAPI + SQLAlchemy 2.0      │
│                                 │          │                                   │
│  ┌───────────────────────────┐  │   HTTP   │  ┌─────────────────────────────┐  │
│  │     React UI & Pages      │  │ ───────► │  │      FastAPI Routers        │  │
│  └─────────────┬─────────────┘  │  (JWT)   │  └──────────────┬──────────────┘  │
│  ┌─────────────▼─────────────┐  │ ◄─────── │  ┌──────────────▼──────────────┐  │
│  │ Local State & API Client  │  │          │  │     JWT Auth Middleware     │  │
│  └─────────────┬─────────────┘  │          │  └──────────────┬──────────────┘  │
│  ┌─────────────▼─────────────┐  │          │  ┌──────────────▼──────────────┐  │
│  │ 🦆 DuckDB-WASM (Local DB) │  │          │  │  Multi-stage Grading Engine │  │
│  └───────────────────────────┘  │          │  │  (AST Checker + Sandbox)    │  │
└─────────────────────────────────┘          │  └──────────────┬──────────────┘  │
                                             │  ┌──────────────▼──────────────┐  │
                                             │  │  🗄️ SQLite Platform Data    │  │
                                             │  │  (its_sql.db + Users/Auth)  │  │
                                             │  └─────────────────────────────┘  │
                                             └───────────────────────────────────┘
```

---

## 🛠️ Technology Stack

| Layer | Tools & Technologies |
| --- | --- |
| **Frontend** | React 18, Vite 5, Tailwind CSS 3, Monaco Editor, DuckDB-WASM |
| **Backend** | FastAPI, SQLAlchemy 2 (Async), Pydantic, python-jose (JWT) |
| **Database** | SQLite (`aiosqlite`) + Bikestore Educational Dataset |
| **Validation** | `sqlglot` (Python AST parsing) |
| **Sandbox** | Dynamic temporary SQLite databases instantly spawned per request |

---

## 🎓 User Roles & Capabilities

1. **Student**: Practice problems, submit queries, and view personal progress. Restricted to specific domains (e.g., `@kmitl.ac.th`).
2. **Teaching Assistant (TA)**: Analyze class progress, view all submissions, and tweak student hints.
3. **Instructor**: Have full CRUD capabilities for Courses, Modules, Lessons, and Problems. Manage TA assignments.
4. **Administrator**: Full system overview, configuration toggles, system log viewers, and global role management.

---

## 🔍 The Strict Grading Pipeline

To prevent "hardcoded" or "cheating" answers, every student submission passes through a rigorous multi-stage pipeline on the backend.

```text
[ 🧑‍💻 Student Submits SQL Query ]
               │
               ▼
1️⃣ [ AST Structural Validation ]  <-- sqlglot (Python)
    • Parses both the Student Query and the Teacher's Golden Query.
    • Strictly checks if the key clauses (JOIN, GROUP BY, ORDER BY, HAVING) match.
    • ❌ Fails: Returns Conceptual Hint (e.g., "Missing JOIN clause").
               │
               ▼ (If Structure Matches)
2️⃣ [ Sandbox Auto-Generation ]    <-- SQLite In-Memory / Temp File
    • Creates a strictly isolated temporary database.
    • Seeds exactly the required dataset (e.g., Bikestore) into the sandbox.
               │
               ▼
3️⃣ [ Dual Execution ] 
    • Runs the Teacher's Golden Query safely.
    • Runs the Student's Query safely (SELECTs only blocked by sandbox limit).
               │
               ▼
4️⃣ [ Result Comparator ]          <-- Pandas / Dataframe Logic
    • Compares Column Names and Row Counts.
    • Verifies exact Data Values and Sorting Orders.
    • Destroys the Sandbox database securely.
               │
               ▼
✅ [ Final Verdict ] Passed / Failed / Detailed Logical Hindi returned to user.
```

### Key Grading Features:
- **Structural Enforcement**: Using `sqlglot`, the system parses both the golden query and the student's query. It explicitly forces the student to use `JOIN`, `GROUP BY`, `ORDER BY`, or `HAVING` exactly as intended by the instructor.
- **Isolated Sandboxes**: Queries never touch the main app DB. Temp DBs are created, queried, and destroyed instantly.
- **DuckDB Local Fallback**: Students can practice continuously without spamming the backend by running queries entirely browser-side via `DuckDB-WASM`.

---

## 🗂️ Project Structure

```bash
ITS-SQL/
├── backend/
│   ├── app/
│   │   ├── api/                 # FastAPI Route handlers (auth, courses, problems, dashboard)
│   │   ├── grading/             # Sandbox environment & comparator engines
│   │   ├── middleware/          # JWT Creation & Verification checks
│   │   ├── models/              # SQLAlchemy models & relationships
│   │   ├── schemas/             # Pydantic typing components
│   │   ├── services/            # Business Logic (AST validator, Grading, Auth)
│   │   ├── config.py            # Environment configurations
│   │   ├── database.py          # Async Engine binding
│   │   ├── main.py              # Application Entrypoint
│   │   └── seed.py              # DB Seeding (Bikestore data & 80+ problems)
│   ├── data/                    # Legacy raw SQL files
│   ├── requirements.txt         # Python dependencies
│   └── .env                     # Environments
│
├── frontend/
│   ├── src/
│   │   ├── components/          # React JSX UI components & Pages
│   │   ├── lib/                 # Core logic libraries
│   │   │   ├── api.js           # Networking client interceptors
│   │   │   ├── db-manager.js    # Local DuckDB WASM instance manager
│   │   │   ├── verifier.js      # Client-side Query execution wrapper
│   │   │   └── hint-engine.js   # Dynamic contextual hint spawner
│   │   ├── styles/              # Global Tailwind CSS definitions
│   │   └── App.jsx              # Main React Router
│   ├── package.json             # Node dependencies
│   └── tailwind.config.js       # UI Stylings
│
└── README.md
```

---

## ⚡ Quick Start

### Prerequisites
- Python 3.10+
- Node.js 18+

### Setup Local Environment

#### 1. Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

pip install -r requirements.txt

# Initial Seed: Creates its_sql.db and loads 80+ practice problems
python -m app.seed  

# Launch the API
python -m uvicorn app.main:app --reload --port 8000
```
*Backend runs independently at [http://localhost:8000]()*
*(Interactive API documentation available at `/docs`)*

#### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```
*Frontend runs at [http://localhost:5173]()*

---

## 📖 API Endpoint Highlights

| Method | Endpoint | Authorization | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Manual JWT registration with domain restraints |
| `POST` | `/api/auth/login` | Public | Validates payload returning signed Access Token |
| `GET` | `/api/courses` | Any | Fetch curriculum hierarchy |
| `GET` | `/api/problems/{id}` | Any | Fetch problem metadata (Markdown UI details) |
| `POST` | `/api/submissions` | Any | Submit raw SQL into the Multi-stage Pipeline |
| `GET` | `/api/dashboard/my-progress`| Any | Yields user-specific statistics |
| `GET` | `/api/admin/stats` | Admin | Overall System Analytics |

---

## 📝 License

This software is released under the **MIT License**.
