#!/usr/bin/env bash
# Start MTG Collection Home (dev mode, no Docker)
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"

echo "=== MTG Collection Home ==="

# --- Backend ---
echo "[backend] Setting up Python environment..."
cd "$ROOT/backend"

if [ ! -d ".venv" ]; then
  python3 -m venv .venv
fi

source .venv/bin/activate
pip install -q -r requirements.txt

echo "[backend] Starting FastAPI on :8008..."
uvicorn main:app --host 127.0.0.1 --port 8008 --reload &
BACKEND_PID=$!
echo "[backend] PID $BACKEND_PID"

# --- Frontend ---
echo "[frontend] Installing dependencies..."
cd "$ROOT/frontend"

if [ ! -d "node_modules" ]; then
  npm install
fi

echo "[frontend] Starting Vite on :5173..."
npm run dev -- --host 127.0.0.1 &
FRONTEND_PID=$!
echo "[frontend] PID $FRONTEND_PID"

echo ""
echo "  Backend:  http://localhost:8008"
echo "  Frontend: http://localhost:5173"
echo "  API docs: http://localhost:8008/docs"
echo ""
echo "Press Ctrl+C to stop both servers."

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit" INT TERM
wait
