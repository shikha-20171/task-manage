from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from flask import Flask, g, jsonify, request
from flask_cors import CORS

from backend.auth import require_auth
from backend.config import Config
from backend.emailer import send_email
from backend.supabase_client import get_supabase


def serialize_profiles() -> list[dict[str, Any]]:
    response = (
        get_supabase()
        .table("profiles")
        .select("id,email,full_name,avatar_url")
        .order("full_name", desc=False)
        .execute()
    )
    return response.data or []


def serialize_tasks(tasks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    if not tasks:
        return []

    profiles = {profile["id"]: profile for profile in serialize_profiles()}
    serialized: list[dict[str, Any]] = []

    for task in tasks:
        serialized.append(
            {
                **task,
                "creator": profiles.get(task["created_by"]),
                "assignee": profiles.get(task["assigned_to"]),
            }
        )

    return serialized


def load_task(task_id: str) -> dict[str, Any] | None:
    response = (
        get_supabase()
        .table("tasks")
        .select("*")
        .eq("id", task_id)
        .limit(1)
        .execute()
    )
    return response.data[0] if response.data else None


def notify_task_created(task: dict[str, Any]) -> None:
    creator = task["creator"]
    assignee = task["assignee"]

    if not assignee:
        return

    body = (
        f"Hi {assignee['full_name'] or assignee['email']},\n\n"
        f"A new task has been assigned to you in TaskFlow.\n\n"
        f"Title: {task['title']}\n"
        f"Description: {task['description'] or 'No description provided.'}\n"
        f"Assigned by: {(creator['full_name'] or creator['email']) if creator else 'Unknown'}\n\n"
        "Please log in to TaskFlow to review it."
    )
    send_email([assignee["email"]], f"New task assigned: {task['title']}", body)


def notify_task_completed(task: dict[str, Any]) -> None:
    creator = task["creator"]
    assignee = task["assignee"]
    recipients = [
        email
        for email in [
            creator["email"] if creator else None,
            assignee["email"] if assignee else None,
        ]
        if email
    ]

    if not recipients:
        return

    completer = g.profile
    body = (
        "A task in TaskFlow has been marked as completed.\n\n"
        f"Title: {task['title']}\n"
        f"Completed by: {completer['full_name'] or completer['email']}\n"
        f"Assigned to: {(assignee['full_name'] or assignee['email']) if assignee else 'Unknown'}\n"
        f"Completed at: {task['completed_at']}\n"
    )
    send_email(recipients, f"Task completed: {task['title']}", body)


app = Flask(__name__)
CORS(
    app,
    resources={r"/api/*": {"origins": [Config.FRONTEND_ORIGIN, "http://localhost:3000"]}},
)


@app.get("/api/health")
def healthcheck():
    return jsonify({"status": "ok"})


@app.get("/api/users")
@require_auth
def list_users():
    return jsonify({"users": serialize_profiles()})


@app.get("/api/tasks")
@require_auth
def list_tasks():
    response = (
        get_supabase()
        .table("tasks")
        .select("*")
        .or_(f"created_by.eq.{g.user_id},assigned_to.eq.{g.user_id}")
        .order("created_at", desc=True)
        .execute()
    )
    return jsonify({"tasks": serialize_tasks(response.data or [])})


@app.post("/api/tasks")
@require_auth
def create_task():
    payload = request.get_json(silent=True) or {}
    title = (payload.get("title") or "").strip()
    description = (payload.get("description") or "").strip()
    assigned_to = payload.get("assigned_to")

    if not title:
        return jsonify({"error": "Task title is required."}), 400

    if not assigned_to:
        return jsonify({"error": "An assignee is required."}), 400

    response = (
        get_supabase()
        .table("tasks")
        .insert(
            {
                "title": title,
                "description": description or None,
                "created_by": g.user_id,
                "assigned_to": assigned_to,
                "status": "open",
            }
        )
        .execute()
    )

    serialized_tasks = serialize_tasks(response.data or [])
    if not serialized_tasks:
        return jsonify({"error": "Task creation failed."}), 500

    task = serialized_tasks[0]
    notify_task_created(task)
    return jsonify({"task": task}), 201


@app.patch("/api/tasks/<task_id>")
@require_auth
def update_task(task_id: str):
    existing_task = load_task(task_id)
    if not existing_task:
        return jsonify({"error": "Task not found."}), 404

    if g.user_id not in {existing_task["created_by"], existing_task["assigned_to"]}:
        return jsonify({"error": "You do not have access to this task."}), 403

    payload = request.get_json(silent=True) or {}
    next_status = payload.get("status")

    if next_status not in {"open", "completed"}:
        return jsonify({"error": "A valid task status is required."}), 400

    update_payload: dict[str, Any] = {"status": next_status}
    update_payload["completed_at"] = (
        datetime.now(timezone.utc).isoformat() if next_status == "completed" else None
    )

    response = (
        get_supabase()
        .table("tasks")
        .update(update_payload)
        .eq("id", task_id)
        .execute()
    )
    serialized_tasks = serialize_tasks(response.data or [])
    if not serialized_tasks:
        return jsonify({"error": "Task update failed."}), 500

    task = serialized_tasks[0]

    if next_status == "completed":
        notify_task_completed(task)

    return jsonify({"task": task})
