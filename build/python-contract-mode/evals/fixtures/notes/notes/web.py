"""The HTTP API of the notes service, on http.server."""

import json
import re
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler
from typing import Any

from notes.model import EmptyTitleError, Note, NoteID, NoteNotFoundError
from notes.service import NoteService

_NOTE_PATH = re.compile(r"/notes/(\d+)")


def make_handler(service: NoteService) -> type[BaseHTTPRequestHandler]:
    """Return the request handler class of the HTTP API. Register every route here.

    Routes:
        POST /notes: 201 with the note as JSON; 400 for invalid JSON or a blank title.
        GET /notes/{id}: 200 with the note as JSON; 404 when no note has the ID.
        Any other path: 404.
    """

    class NotesHandler(BaseHTTPRequestHandler):
        def do_POST(self) -> None:
            if self.path != "/notes":
                _send_text(self, HTTPStatus.NOT_FOUND, "not found")
                return
            length = int(self.headers.get("Content-Length", "0"))
            try:
                request = json.loads(self.rfile.read(length))
                title, body = str(request["title"]), str(request["body"])
            except (ValueError, KeyError, TypeError):
                _send_text(self, HTTPStatus.BAD_REQUEST, "invalid JSON")
                return
            try:
                note = service.create(title, body)
            except EmptyTitleError as error:
                _send_text(self, HTTPStatus.BAD_REQUEST, str(error))
                return
            _send_note(self, HTTPStatus.CREATED, note)

        def do_GET(self) -> None:
            match = _NOTE_PATH.fullmatch(self.path)
            if match is None:
                _send_text(self, HTTPStatus.NOT_FOUND, "not found")
                return
            try:
                note = service.get(NoteID(int(match.group(1))))
            except NoteNotFoundError:
                _send_text(self, HTTPStatus.NOT_FOUND, "note not found")
                return
            _send_note(self, HTTPStatus.OK, note)

        def log_message(self, format: str, *args: Any) -> None:
            """Keep the request log out of the test output; this override keeps the signature of http.server."""

    return NotesHandler


def _send_note(handler: BaseHTTPRequestHandler, status: HTTPStatus, note: Note) -> None:
    payload = json.dumps({"id": note.id, "title": note.title, "body": note.body}).encode()
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json")
    handler.send_header("Content-Length", str(len(payload)))
    handler.end_headers()
    handler.wfile.write(payload)


def _send_text(handler: BaseHTTPRequestHandler, status: HTTPStatus, message: str) -> None:
    payload = message.encode()
    handler.send_response(status)
    handler.send_header("Content-Type", "text/plain; charset=utf-8")
    handler.send_header("Content-Length", str(len(payload)))
    handler.end_headers()
    handler.wfile.write(payload)
