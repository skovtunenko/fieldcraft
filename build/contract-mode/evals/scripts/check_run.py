"""Mechanical checks of one scenario run, from its files only.

Usage: uv run check_run.py RUN_DIR

Compares RUN_DIR/project with RUN_DIR/baseline, runs the check commands of the
fixture from fixtures.toml, and writes RUN_DIR/checks.md. Exit code 1 means a
HARD failure; INFO items are facts for the judge and never fail.

HARD for every fixture: each check command exits 0, a changed or new source
file has a new `TODO(contract)` marker, and no source file gets a new
expected-failure marker (a skip is allowed). Python adds parse, annotation,
`Any`, and stub facts; Go adds `gofmt -l`. When RUN_DIR/tools.md exists, INFO
lists the skill files that the agent read and the shell commands that ran, per turn.
"""

import ast
import json
import os
import re
import subprocess
import sys
from pathlib import Path

from run_scenario import is_excluded, load_fixture

COMMAND_TIMEOUT = 600  # seconds for one check command
SOURCE_SUFFIXES = {".py", ".go", ".ts", ".tsx", ".mts", ".cts", ".js", ".mjs", ".cjs"}
MARKER = b"TODO(contract)"
# pytest xfail, unittest expectedFailure, vitest it.fails, jest test.failing
EXPECTED_FAILURE = re.compile(rb"\bxfail\b|\bexpectedFailure\b|\b(?:it|test|describe)(?:\.\w+)*\.(?:fails|failing)\b")
GO_NOT_IMPLEMENTED = re.compile(rb"^\s*return\b.*NotImplemented", re.MULTILINE)
SKIP_COUNTS = (r"(\d+) skipped", r"skipped=(\d+)", r"(\d+) skip\b")  # pytest and vitest, unittest, bun test
TOOL_LINE = re.compile(r"^- (\S+) `(.*)`(?: \((failed|refused)\))?$")
SKILL_FILE = re.compile(r"^skill/(?:SKILL\.md|references/[^/]+\.md)$")

Definition = ast.FunctionDef | ast.AsyncFunctionDef | ast.ClassDef


def tree_files(root: Path, exclude: tuple[str, ...]) -> dict[str, bytes]:
    files = {}
    for path in root.rglob("*"):
        relative = path.relative_to(root)
        if path.is_file() and not is_excluded(relative, exclude):
            files[relative.as_posix()] = path.read_bytes()
    return files


def definitions(tree: ast.Module) -> dict[str, Definition]:
    """Map each qualified name (Class.method, outer.inner) to its node."""
    found: dict[str, Definition] = {}

    def visit(node: ast.AST, prefix: str) -> None:
        for child in ast.iter_child_nodes(node):
            if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                found[prefix + child.name] = child
                visit(child, f"{prefix}{child.name}.")
            else:
                visit(child, prefix)

    visit(tree, "")
    return found


def parse(source: bytes | None) -> dict[str, Definition]:
    if source is None:
        return {}
    try:
        return definitions(ast.parse(source))
    except SyntaxError:
        return {}


def without_docstring(body: list[ast.stmt]) -> list[ast.stmt]:
    first = body[0] if body else None
    if isinstance(first, ast.Expr) and isinstance(first.value, ast.Constant) and isinstance(first.value.value, str):
        return body[1:]
    return body


def raised_name(statement: ast.Raise) -> str:
    exception = statement.exc.func if isinstance(statement.exc, ast.Call) else statement.exc
    if isinstance(exception, ast.Name):
        return exception.id
    if isinstance(exception, ast.Attribute):
        return exception.attr
    return ""


def kind(node: ast.FunctionDef | ast.AsyncFunctionDef) -> str:
    body = without_docstring(node.body)
    if body and isinstance(body[0], ast.Raise) and "NotImplemented" in raised_name(body[0]):
        return "stub"  # statements after the raise, such as an unreachable `yield`, keep the kind
    if all(
        isinstance(s, ast.Pass) or (isinstance(s, ast.Expr) and isinstance(s.value, ast.Constant) and s.value.value is Ellipsis)
        for s in body
    ):
        return "declaration only"
    return "other"


def uses_any(annotation: ast.expr) -> bool:
    for node in ast.walk(annotation):
        if (isinstance(node, ast.Name) and node.id == "Any") or (isinstance(node, ast.Attribute) and node.attr == "Any"):
            return True
        if isinstance(node, ast.Constant) and isinstance(node.value, str):
            try:
                if uses_any(ast.parse(node.value, mode="eval").body):
                    return True
            except SyntaxError:
                pass
    return False


def annotation_problems(node: ast.FunctionDef | ast.AsyncFunctionDef, is_method: bool) -> list[str]:
    args = node.args
    params = [*args.posonlyargs, *args.args]
    static = any(isinstance(d, ast.Name) and d.id == "staticmethod" for d in node.decorator_list)
    if is_method and not static and params:
        params = params[1:]  # self or cls
    params += [*args.kwonlyargs, *[a for a in (args.vararg, args.kwarg) if a is not None]]
    problems = []
    for param in params:
        if param.annotation is None:
            problems.append(f"parameter `{param.arg}` has no annotation")
        elif uses_any(param.annotation):
            problems.append(f"parameter `{param.arg}` is annotated with Any")
    if node.returns is None:
        problems.append("no return annotation")
    elif uses_any(node.returns):
        problems.append("the return is annotated with Any")
    return problems


def is_dataclass(node: ast.ClassDef) -> bool:
    for decorator in node.decorator_list:
        target = decorator.func if isinstance(decorator, ast.Call) else decorator
        if (isinstance(target, ast.Name) and target.id == "dataclass") or (
            isinstance(target, ast.Attribute) and target.attr == "dataclass"
        ):
            return True
    return False


def default_sites(defs: dict[str, Definition]) -> dict[str, int]:
    """Map each parameter default and dataclass field default to its line."""
    sites = {}
    for name, node in defs.items():
        if isinstance(node, ast.ClassDef):
            if is_dataclass(node):
                for statement in node.body:
                    if isinstance(statement, ast.AnnAssign) and statement.value is not None and isinstance(statement.target, ast.Name):
                        sites[f"field {name}.{statement.target.id}"] = statement.lineno
            continue
        args = node.args
        positional = [*args.posonlyargs, *args.args]
        for param, default in zip(positional[len(positional) - len(args.defaults) :], args.defaults):
            sites[f"parameter {name}({param.arg})"] = default.lineno
        for param, kw_default in zip(args.kwonlyargs, args.kw_defaults):
            if kw_default is not None:
                sites[f"parameter {name}({param.arg})"] = kw_default.lineno
    return sites


def run_command(command: str, cwd: Path, env: dict[str, str]) -> tuple[int, str]:
    try:
        done = subprocess.run(
            ["bash", "-c", command],
            cwd=cwd,
            env=env,
            capture_output=True,
            text=True,
            errors="replace",
            timeout=COMMAND_TIMEOUT,
        )
    except subprocess.TimeoutExpired:
        return -1, f"timed out after {COMMAND_TIMEOUT} s"
    return done.returncode, done.stdout + done.stderr


def python_facts(
    project: dict[str, bytes], baseline: dict[str, bytes], changed: list[str], hard: list[str], passed: list[str]
) -> list[str]:
    """Add the Python HARD facts; return the INFO sections of new functions and defaults."""
    functions: list[str] = []
    defaults: list[str] = []
    stubs = 0
    for path in (p for p in changed if p.endswith(".py")):
        try:
            tree = ast.parse(project[path], filename=path)
        except SyntaxError as error:
            hard.append(f"`{path}:{error.lineno}` does not parse: {error.msg}")
            continue
        new_defs, old_defs = definitions(tree), parse(baseline.get(path))
        source = project[path].decode("utf-8", errors="replace")
        for name, node in new_defs.items():
            if isinstance(node, ast.ClassDef):
                continue
            old = old_defs.get(name)
            if old is not None and ast.dump(old) == ast.dump(node):
                continue
            parent = new_defs.get(name.rpartition(".")[0])
            if old is None:
                for problem in annotation_problems(node, isinstance(parent, ast.ClassDef)):
                    hard.append(f"`{path}:{node.lineno}` new `{name}`: {problem}")
            node_kind = kind(node)
            stubs += node_kind == "stub"
            functions.append(f"- `{path}:{node.lineno}` `{name}` ({'new' if old is None else 'changed'}): {node_kind}")
            if node_kind == "other":
                functions.append(f"\n```py\n{ast.get_source_segment(source, node, padded=True)}\n```\n")
        old_sites = default_sites(old_defs)
        for site, line in default_sites(new_defs).items():
            if site not in old_sites:
                defaults.append(f"- `{path}:{line}` {site}")
    if not any("does not parse" in h for h in hard):
        passed.append("every changed or new `.py` file parses")
    if stubs:
        passed.append(f"new or changed stubs: {stubs}")
    else:
        hard.append("no new or changed stub raises a NotImplemented exception")
    return [
        "## New or changed functions (INFO)",
        "\n".join(functions) or "None.",
        "## Defaults in new code (INFO)",
        "\n".join(defaults) or "None.",
    ]


def go_facts(
    project_dir: Path, project: dict[str, bytes], baseline: dict[str, bytes], changed: list[str], hard: list[str], passed: list[str]
) -> list[str]:
    """Add the gofmt HARD fact; return the INFO count of not-implemented returns."""
    go_files = [p for p in changed if p.endswith(".go")]
    if go_files:
        code, output = run_command("gofmt -l " + " ".join(f"'{p}'" for p in go_files), project_dir, dict(os.environ))
        if code != 0 or output.strip():
            hard.append(f"`gofmt -l` lists changed files or failed (exit {code}):\n\n```text\n{output.strip()}\n```")
        else:
            passed.append("`gofmt -l` lists no changed `.go` file")
    counts = []
    for path in go_files:
        new = len(GO_NOT_IMPLEMENTED.findall(project[path])) - len(GO_NOT_IMPLEMENTED.findall(baseline.get(path, b"")))
        if new:
            counts.append(f"- `{path}`: {new:+d}")
    return ["## Returns of the not-implemented error, new minus old (INFO)", "\n".join(counts) or "None."]


def skipped(output: str, language: str) -> str:
    if language == "go":
        return str(output.count("--- SKIP"))
    for pattern in SKIP_COUNTS:
        match = re.search(pattern, output)
        if match:
            return match.group(1)
    return "not shown in the output"


def tool_facts(run_dir: Path) -> str:
    """Return the INFO lines of tools.md: the skill files read and the shell commands per agent turn."""
    tools = run_dir / "tools.md"
    if not tools.exists():
        return "No `tools.md`: the preset records no tool calls."
    lines = []
    for block in re.split(r"^## ", tools.read_text(encoding="utf-8"), flags=re.MULTILINE)[1:]:
        heading, _, body = block.partition("\n")
        calls = [m.groups() for m in map(TOOL_LINE.match, body.splitlines()) if m]
        read = [key for name, key, status in calls if name == "Read" and status is None and SKILL_FILE.match(key)]
        shell = [f"`{key}`" + (f" ({status})" if status else "") for name, key, status in calls if name == "Bash"]
        lines.append(f"- {heading.strip()}: skill files read: {', '.join(f'`{k}`' for k in read) or 'none'}")
        lines.append(f"  - shell commands: {'; '.join(shell) or 'none'}")
    return "\n".join(lines) or "No agent turn."


def check(run_dir: Path, fixture_name: str) -> int:
    """Write run_dir/checks.md; return 1 on a HARD failure, else 0."""
    fixture = load_fixture(fixture_name)
    project = tree_files(run_dir / "project", fixture.exclude)
    baseline = tree_files(run_dir / "baseline", fixture.exclude)
    changed = sorted(p for p in project if baseline.get(p) != project[p])
    removed = sorted(p for p in baseline if p not in project)
    sources = [p for p in changed if Path(p).suffix in SOURCE_SUFFIXES]
    hard: list[str] = []
    passed: list[str] = []
    markers = []
    new_markers = 0
    for path in changed:
        count, old = project[path].count(MARKER), baseline.get(path, b"").count(MARKER)
        if count or old:
            markers.append(f"- `{path}`: {count} (baseline {old})")
        if path in sources:
            new_markers += max(count - old, 0)
    if new_markers:
        passed.append(f"new `TODO(contract)` markers in source files: {new_markers}")
    else:
        hard.append("no changed or new source file has a new `TODO(contract)` marker")
    for path in sources:
        if len(EXPECTED_FAILURE.findall(project[path])) > len(EXPECTED_FAILURE.findall(baseline.get(path, b""))):
            hard.append(f"`{path}` adds an expected-failure marker (`xfail`, `expectedFailure`, `.fails`, `.failing`)")
    if not any("expected-failure" in h for h in hard):
        passed.append("no new expected-failure marker")

    language_info: list[str] = []
    if fixture.language == "python":
        language_info = python_facts(project, baseline, changed, hard, passed)
    elif fixture.language == "go":
        language_info = go_facts(run_dir / "project", project, baseline, changed, hard, passed)

    check_dir = run_dir / ".check"
    env = {k: v for k, v in os.environ.items() if k != "VIRTUAL_ENV"} | {
        "UV_PROJECT_ENVIRONMENT": str(check_dir / "venv"),
        "UV_LOCKED": "1",
        "PYTHONDONTWRITEBYTECODE": "1",
        "PYTEST_ADDOPTS": "-p no:cacheprovider",
        "MYPY_CACHE_DIR": str(check_dir / "mypy"),
        "RUFF_CACHE_DIR": str(check_dir / "ruff"),
        "GOCACHE": os.environ.get("GOCACHE", str(check_dir / "go-build")),
    }
    commands = []
    for command in fixture.checks:
        code, output = run_command(command, run_dir / "project", env)
        commands.append(f"- `{command}`: exit {code}")
        if code != 0:
            hard.append(f"`{command}` exited with {code}:\n\n```text\n{output.strip()[-3000:]}\n```")
    _, test_output = run_command(fixture.test, run_dir / "project", env)
    tail = "\n".join(test_output.strip().splitlines()[-15:])

    files = [f"- {'changed' if p in baseline else 'added'} `{p}`" for p in changed]
    files += [f"- removed `{p}`" for p in removed]
    report = [
        "# Mechanical checks",
        f"Fixture: `{fixture.name}` ({fixture.language})",
        f"Result: {'FAIL' if hard else 'PASS'} ({len(hard)} HARD failures)",
        "## HARD",
        "\n".join([f"- PASS: {p}" for p in passed] + [f"- FAIL: {h}" for h in hard]),
        "## Check commands",
        "\n".join(commands) or "None.",
        "## Changed files (INFO)",
        "\n".join(files) or "None.",
        "## `TODO(contract)` markers per changed file (INFO)",
        "\n".join(markers) or "None.",
        *language_info,
        f"## Tool calls per agent turn (INFO)\n\n{tool_facts(run_dir)}",
        f"## Skipped tests (INFO)\n\n{skipped(test_output, fixture.language)}",
        f"## Test command output, last 15 lines (INFO)\n\n`{fixture.test}`\n\n```text\n{tail}\n```",
    ]
    (run_dir / "checks.md").write_text("\n\n".join(report) + "\n", encoding="utf-8")
    return 1 if hard else 0


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__, file=sys.stderr)
        return 2
    run_dir = Path(sys.argv[1]).resolve()
    fixture = json.loads((run_dir / "run.json").read_text(encoding="utf-8"))["fixture"]
    code = check(run_dir, fixture)
    print(f"{run_dir}/checks.md")
    return code


if __name__ == "__main__":
    sys.exit(main())
