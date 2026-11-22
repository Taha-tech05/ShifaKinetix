"""Dependencies are pinned, and requirements.lock agrees with requirements.txt."""

import re
from pathlib import Path

SERVER = Path(__file__).resolve().parents[1]
PIN = re.compile(r"^(?P<name>[A-Za-z0-9_.\-]+)(?:\[[A-Za-z0-9_,\-]+\])?==(?P<version>[0-9][A-Za-z0-9_.!+\-]*)$")


def read(name: str) -> list[str]:
    lines = (SERVER / name).read_text(encoding="utf-8").splitlines()
    return [ln.strip() for ln in lines if ln.strip() and not ln.strip().startswith("#")]


def pins(lines: list[str]) -> dict[str, str]:
    out = {}
    for line in lines:
        match = PIN.match(line)
        assert match, f"{line!r} is not pinned with == (pin it, then update requirements.lock)"
        out[re.sub(r"[-_.]+", "-", match["name"]).lower()] = match["version"]
    return out


def test_every_direct_dependency_is_pinned_to_an_exact_version():
    assert len(pins(read("requirements.txt"))) == len(read("requirements.txt")) > 0


def test_the_lock_pins_every_package_exactly():
    assert len(pins(read("requirements.lock"))) == len(read("requirements.lock"))


def test_the_lock_agrees_with_requirements_txt():
    direct, lock = pins(read("requirements.txt")), pins(read("requirements.lock"))
    missing = sorted(set(direct) - set(lock))
    assert not missing, f"missing from requirements.lock: {missing}"
    different = {n: (direct[n], lock[n]) for n in direct if direct[n] != lock[n]}
    assert not different, f"versions differ between requirements.txt and requirements.lock: {different}"


def test_migrations_tool_is_a_declared_dependency():
    assert "alembic" in pins(read("requirements.txt"))
