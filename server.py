from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse
import csv
import json
import mimetypes
import uuid

ROOT = Path(__file__).parent
STATIC = ROOT / "static"
DATA = ROOT / "data"

SCHEMAS = {
    "students": ["id", "name", "email", "course", "year", "joined_on"],
    "attendance": ["id", "student_id", "date", "status"],
    "marks": ["id", "student_id", "subject", "score", "max_score", "exam"],
}


def csv_path(resource):
    return DATA / f"{resource}.csv"


def ensure_data_files():
    DATA.mkdir(exist_ok=True)
    for resource, headers in SCHEMAS.items():
        path = csv_path(resource)
        if not path.exists():
            with path.open("w", newline="", encoding="utf-8") as file:
                csv.DictWriter(file, fieldnames=headers).writeheader()


def read_rows(resource):
    with csv_path(resource).open(newline="", encoding="utf-8") as file:
        return list(csv.DictReader(file))


def write_rows(resource, rows):
    with csv_path(resource).open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=SCHEMAS[resource])
        writer.writeheader()
        writer.writerows(rows)


def add_row(resource, payload):
    row = {field: str(payload.get(field, "")).strip() for field in SCHEMAS[resource]}
    row["id"] = uuid.uuid4().hex[:8]
    with csv_path(resource).open("a", newline="", encoding="utf-8") as file:
        csv.DictWriter(file, fieldnames=SCHEMAS[resource]).writerow(row)
    return row


class AppHandler(BaseHTTPRequestHandler):
    def send_json(self, data, status=200):
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/summary":
            students = read_rows("students")
            attendance = read_rows("attendance")
            present = sum(row["status"] == "Present" for row in attendance)
            rate = round(present / len(attendance) * 100) if attendance else 0
            self.send_json({"students": len(students), "attendance_rate": rate, "marks": len(read_rows("marks"))})
            return
        if path.startswith("/api/"):
            resource = path.removeprefix("/api/")
            if resource in SCHEMAS:
                self.send_json(read_rows(resource))
                return
            self.send_json({"error": "Resource not found"}, 404)
            return
        self.serve_static(path)

    def do_POST(self):
        resource = urlparse(self.path).path.removeprefix("/api/")
        if resource not in SCHEMAS:
            self.send_json({"error": "Resource not found"}, 404)
            return
        try:
            length = int(self.headers.get("Content-Length", 0))
            payload = json.loads(self.rfile.read(length) or "{}")
            required = {field for field in SCHEMAS[resource] if field != "id"}
            missing = [field for field in required if not str(payload.get(field, "")).strip()]
            if missing:
                self.send_json({"error": f"Missing: {', '.join(missing)}"}, 400)
                return
            self.send_json(add_row(resource, payload), 201)
        except (ValueError, json.JSONDecodeError):
            self.send_json({"error": "Invalid request"}, 400)

    def serve_static(self, path):
        relative = "index.html" if path in ("", "/") else path.lstrip("/")
        requested = (STATIC / relative).resolve()
        if STATIC.resolve() not in requested.parents and requested != STATIC.resolve():
            self.send_error(403)
            return
        if not requested.is_file():
            self.send_error(404)
            return
        content = requested.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mimetypes.guess_type(requested.name)[0] or "application/octet-stream")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def log_message(self, format, *args):
        print(f"{self.address_string()} - {format % args}")


if __name__ == "__main__":
    ensure_data_files()
    server = ThreadingHTTPServer(("localhost", 8000), AppHandler)
    print("Attendance tracker running at http://localhost:8000")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped")
        server.server_close()
