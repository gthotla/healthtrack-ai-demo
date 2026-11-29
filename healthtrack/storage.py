"""SQLite persistence for explicitly saved prediction results."""

import json
from pathlib import Path
import sqlite3
from typing import Any


class ResultStoreUnavailable(Exception):
    """Raised when saved-result persistence cannot complete."""


class SQLiteResultStore:
    def __init__(self, database_path: str | Path) -> None:
        self.database_path = Path(database_path)

    def initialize(self) -> None:
        connection = self._connect()
        try:
            with connection:
                connection.execute(
                    """
                    CREATE TABLE IF NOT EXISTS saved_results (
                        id TEXT PRIMARY KEY,
                        symptoms_json TEXT NOT NULL,
                        predictions_json TEXT NOT NULL,
                        created_at TEXT NOT NULL
                    )
                    """
                )
        except sqlite3.Error as error:
            raise ResultStoreUnavailable("Could not initialize result storage") from error
        finally:
            connection.close()

    def save(self, result: dict[str, Any]) -> None:
        connection = self._connect()
        try:
            with connection:
                connection.execute(
                    """
                    INSERT INTO saved_results
                        (id, symptoms_json, predictions_json, created_at)
                    VALUES (?, ?, ?, ?)
                    """,
                    (
                        result["id"],
                        json.dumps(result["symptoms"]),
                        json.dumps(result["predictions"]),
                        result["createdAt"],
                    ),
                )
        except sqlite3.Error as error:
            raise ResultStoreUnavailable("Could not save result") from error
        finally:
            connection.close()

    def get(self, result_id: str) -> dict[str, Any] | None:
        connection = self._connect()
        try:
            row = connection.execute(
                """
                SELECT id, symptoms_json, predictions_json, created_at
                FROM saved_results
                WHERE id = ?
                """,
                (result_id,),
            ).fetchone()
        except sqlite3.Error as error:
            raise ResultStoreUnavailable("Could not retrieve result") from error
        finally:
            connection.close()

        if row is None:
            return None

        try:
            return {
                "id": row["id"],
                "symptoms": json.loads(row["symptoms_json"]),
                "predictions": json.loads(row["predictions_json"]),
                "createdAt": row["created_at"],
            }
        except (KeyError, TypeError, ValueError) as error:
            raise ResultStoreUnavailable("Saved result is invalid") from error

    def _connect(self) -> sqlite3.Connection:
        try:
            connection = sqlite3.connect(self.database_path, timeout=5)
        except sqlite3.Error as error:
            raise ResultStoreUnavailable("Could not connect to result storage") from error
        connection.row_factory = sqlite3.Row
        return connection
