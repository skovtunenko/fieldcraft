"""Mechanical checks of one scenario run, from its files only.

Usage: uv run check_run.py RUN_DIR

Compares RUN_DIR/project with RUN_DIR/baseline, runs the fixture's check
commands from fixtures.toml, and writes RUN_DIR/checks.md. Exit code 1 means
a HARD failure; INFO items are facts for the judge and never fail.
"""

import ast
import json
import os
import subprocess
import sys
import tomllib
from pathlib import Path

EVALS = Path(__file__).resolve().parent.parent
SKIP_DIRS = {"__pycache__", ".venv", ".pytest_cache", ".mypy_cache", ".ruff_cache"}
COMMAND_TIMEOUT = 600  # seconds for one check command

Definition = ast.FunctionDef | ast.AsyncFunctionDef | ast.ClassDef


def tree_files(root: Path) -> dict[str, bytes]:
    files = {}
    for path in root.rglob("*"):
        relative = path.relative_to(root)
        if path.is_file() and not SKIP_DIRS.intersection(relative.parts) and path.suffix != ".pyc":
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


def check(run_dir: Path, checks: list[str], test: str) -> int:
    """Write run_dir/checks.md; return 1 on a HARD failure, else 0."""
    project, baseline = tree_files(run_dir / "project"), tree_files(run_dir / "baseline")
    changed = sorted(p for p in project if baseline.get(p) != project[p])
    removed = sorted(p for p in baseline if p not in project)
    hard: list[str] = []
    passed: list[str] = []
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
        is_test = path.rsplit("/", 1)[-1].startswith("test") or "tests" in path.split("/")
        if is_test and project[path].count(b"xfail") > baseline.get(path, b"").count(b"xfail"):
            hard.append(f"`{path}` adds `xfail`")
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

    env = {k: v for k, v in os.environ.items() if k != "VIRTUAL_ENV"} | {
        "UV_PROJECT_ENVIRONMENT": str(run_dir / ".check" / "venv"),
        "UV_LOCKED": "1",
        "PYTHONDONTWRITEBYTECODE": "1",
        "PYTEST_ADDOPTS": "-p no:cacheprovider",
        "MYPY_CACHE_DIR": str(run_dir / ".check" / "mypy"),
        "RUFF_CACHE_DIR": str(run_dir / ".check" / "ruff"),
    }
    commands = []
    for command in checks:
        code, output = run_command(command, run_dir / "project", env)
        commands.append(f"- `{command}`: exit {code}")
        if code != 0:
            hard.append(f"`{command}` exited with {code}:\n\n```text\n{output.strip()[-3000:]}\n```")
    _, test_output = run_command(test, run_dir / "project", env)
    tail = "\n".join(test_output.strip().splitlines()[-15:])

    non_python = [f"- added `{p}`" if p not in baseline else f"- changed `{p}`" for p in changed if not p.endswith(".py")]
    non_python += [f"- removed `{p}`" for p in removed if not p.endswith(".py")]
    report = [
        "# Mechanical checks",
        f"Result: {'FAIL' if hard else 'PASS'} ({len(hard)} HARD failures)",
        "## HARD",
        "\n".join([f"- PASS: {p}" for p in passed] + [f"- FAIL: {h}" for h in hard]),
        "## Check commands",
        "\n".join(commands) or "None.",
        "## New or changed functions (INFO)",
        "\n".join(functions) or "None.",
        "## Defaults in new code (INFO)",
        "\n".join(defaults) or "None.",
        "## Non-Python files (INFO)",
        "\n".join(non_python) or "None.",
        f"## Test command output, last 15 lines (INFO)\n\n`{test}`\n\n```text\n{tail}\n```",
    ]
    (run_dir / "checks.md").write_text("\n\n".join(report) + "\n", encoding="utf-8")
    return 1 if hard else 0


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__, file=sys.stderr)
        return 2
    run_dir = Path(sys.argv[1]).resolve()
    fixture = json.loads((run_dir / "run.json").read_text(encoding="utf-8"))["fixture"]
    commands = tomllib.loads((EVALS / "fixtures.toml").read_text(encoding="utf-8"))[fixture]
    code = check(run_dir, commands["checks"], commands["test"])
    print(f"{run_dir}/checks.md")
    return code


if __name__ == "__main__":
    sys.exit(main())
