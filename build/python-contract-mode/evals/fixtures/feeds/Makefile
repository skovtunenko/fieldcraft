# Commands of the feeds service. Every tool runs through uv.
.PHONY: check typecheck test demo

check: typecheck test

typecheck:
	uv run mypy --strict src tests

test:
	uv run pytest

demo:
	uv run python -m feeds.demo
