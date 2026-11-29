# Changelog

## Unreleased

### Added

- Flask JSON endpoints for health status, supported symptoms, predictions, and
  saved-result retrieval.
- Server-side symptom validation and consistent JSON error responses.
- SQLite persistence for results explicitly saved by the client.
- A standalone `python model/train.py` command that trains the API's KNN model
  and writes model metadata and inference artifacts.
- Flask test-client coverage for endpoint success, validation, missing results,
  and unavailable model behavior.
- A responsive browser app for symptom selection, condition suggestions,
  confidence-score display, and optional saved-result retrieval.

### Changed

- Updated setup, architecture, and agent documentation to describe the browser
  app and local SQLite storage.
