#!/usr/bin/env python3

import ast
import json
import os
import re
import shutil
import subprocess
import tempfile
import tomllib
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
CONFIG = ROOT / "dot_config"
BIN = ROOT / "private_dot_local/bin"


def check_scripts():
    locations = [BIN, CONFIG / "fuzzel/scripts", CONFIG / "tmux/scripts"]
    for directory in locations:
        for path in sorted(directory.glob("executable_*")):
            source = path.read_text()
            if source.startswith("#!/usr/bin/env bash\n"):
                subprocess.run(["bash", "-n", path], check=True)
            elif source.startswith("#!/usr/bin/env python3\n"):
                ast.parse(source, filename=str(path))

    for path in (ROOT / "dot_zprofile", ROOT / "dot_zshrc", *sorted((CONFIG / "zsh").glob("*.zsh"))):
        subprocess.run(["zsh", "-n", path], check=True)

    lua_files = sorted((CONFIG / "nvim").rglob("*.lua"))
    subprocess.run(
        ["luajit", "-e", "for _, path in ipairs(arg) do assert(loadfile(path)) end",
         "--", "/dev/null", *lua_files],
        check=True,
    )


def check_workspaces():
    sway_workspaces = (CONFIG / "sway/config.d/40-workspaces.conf").read_text()
    workspaces = dict(re.findall(r'^set \$ws_(\w+)\s+"([^"]+)"$', sway_workspaces, re.M))
    scratch = workspaces.get("scratch")
    waybar = json.loads((CONFIG / "waybar/config.jsonc").read_text())["sway/workspaces"]
    if not scratch or list(waybar["format-icons"]) != list(workspaces.values()):
        raise SystemExit("Sway workspace names and Waybar icon mappings differ.")
    if list(waybar["persistent-workspaces"]) != [
        name for name in workspaces.values() if name != scratch
    ]:
        raise SystemExit("Waybar should keep all configured workspaces except Scratch persistent.")

    controller = (BIN / "executable_ps4-controller").read_text()
    game = (BIN / "executable_game-workspace").read_text()
    for name in ("web", "scratch"):
        if f'WORKSPACE_{name.upper()} = "{workspaces.get(name)}"' not in controller:
            raise SystemExit(f"The PS4 controller's {name} workspace differs from Sway.")
    if f'${{GAME_WS_NAME:-{scratch}}}' not in game:
        raise SystemExit("The Steam helper's default Scratch workspace differs from Sway.")


def check_modes():
    config = (CONFIG / "sway/config.d/70-modes.conf").read_text()
    modes = set(re.findall(r'^mode "([^"]+)" \{$', config, re.M))
    bindings = (CONFIG / "sway/config.d/60-bindings.conf").read_text()
    power = r"set \$power_bind bindsym --locked --no-repeat XF86PowerOff exec ~/.local/bin/graceful-poweroff"
    if not re.search(rf"^{power}$", bindings, re.M) or not re.search(r"^\$power_bind$", bindings, re.M):
        raise SystemExit("The power binding must be defined and bound in 60-bindings.conf.")
    blocks = dict(re.findall(r'^mode "([^"]+)" \{(.*?)^\}$', config, re.M | re.S))
    if set(blocks) != modes:
        raise SystemExit("Could not read every Sway mode block.")
    for mode, block in blocks.items():
        if "$power_bind" not in block:
            raise SystemExit(f"Sway mode {mode} drops the power key binding.")
    helper = ast.parse((BIN / "executable_waybar-sway-mode").read_text())
    icons = next(
        ast.literal_eval(node.value)
        for node in helper.body
        if isinstance(node, ast.Assign)
        and any(isinstance(target, ast.Name) and target.id == "ICONS" for target in node.targets)
    )
    css = (CONFIG / "waybar/mode-help.css").read_text()
    for selector, expected in (
        ("custom-sway-mode", {"default", "panel-open"} | {mode.lower() for mode in modes}),
        ("mode-help", {mode.lower() for mode in modes}),
    ):
        classes = set(re.findall(rf"#{selector}\.([\w-]+)", css))
        if classes != expected:
            raise SystemExit(f"Sway modes and #{selector} CSS classes differ.")
    if set(icons) != modes | {"default"}:
        raise SystemExit("Sway modes and the Waybar helper icon mappings differ.")


def check_shutdown():
    systemd = ROOT / "etc/systemd"
    for manager in ("system", "user"):
        path = systemd / f"{manager}.conf.d/shutdown-timeouts.conf"
        if not re.search(r"^\[Manager\]\s*\n(?:#.*\n)*DefaultTimeoutStopSec=\S+", path.read_text(), re.M):
            raise SystemExit(f"{path.relative_to(ROOT)}: set DefaultTimeoutStopSec under [Manager].")
    subprocess.run(
        ["systemd-analyze", "verify", systemd / "system/graceful-flush.service"],
        check=True,
    )


def check_desktop():
    with tempfile.TemporaryDirectory(prefix="dotfiles-check-") as directory:
        home = Path(directory)
        config = home / ".config"
        runtime = home / "runtime"
        runtime.mkdir(mode=0o700)
        env = dict(os.environ, HOME=str(home), XDG_CONFIG_HOME=str(config),
                   XDG_RUNTIME_DIR=str(runtime))

        units = config / "systemd/user"
        shutil.copytree(CONFIG / "systemd/user", units)
        # tmux-sessions.service runs a script from ~/.config/tmux/scripts.
        tmux_scripts = config / "tmux/scripts"
        tmux_scripts.mkdir(parents=True)
        for source in (CONFIG / "tmux/scripts").glob("executable_*"):
            target = tmux_scripts / source.name.removeprefix("executable_")
            shutil.copyfile(source, target)
            target.chmod(0o700)
        scripts = home / ".local/bin"
        scripts.mkdir(parents=True)
        for source in BIN.glob("executable_*"):
            target = scripts / source.name.removeprefix("executable_")
            shutil.copyfile(source, target)
            target.chmod(0o700)
        result = subprocess.run(
            ["systemd-analyze", "--user", "verify", "/usr/lib/systemd/user/sway-session.target",
             *sorted(units.glob("*.service")), *sorted(units.glob("*.timer"))],
            env=env, capture_output=True, text=True,
        )
        if result.returncode or "ordering cycle" in result.stderr:
            raise SystemExit(result.stderr.rstrip() or "Systemd unit verification failed.")

        (config / "sway").symlink_to(CONFIG / "sway", target_is_directory=True)
        (config / "xkb").symlink_to(CONFIG / "xkb", target_is_directory=True)
        # sway -C exits 0 when the error is in an included file, so the log
        # is scanned as well as the exit status.
        result = subprocess.run(
            ["sway", "-C", "-c", config / "sway/config"],
            env=dict(env, WLR_BACKENDS="headless", WLR_RENDERER="pixman"),
            capture_output=True, text=True,
        )
        if result.returncode or "[ERROR]" in result.stderr:
            raise SystemExit(result.stderr.rstrip() or "Sway configuration check failed.")


def main():
    required = ("bash", "zsh", "luajit", "sway", "systemd-analyze")
    missing = [name for name in required if not shutil.which(name)]
    if missing:
        raise SystemExit("Missing validation tools: " + ", ".join(missing))

    check_scripts()
    check_workspaces()
    check_modes()
    with (CONFIG / "starship.toml").open("rb") as config:
        tomllib.load(config)
    check_desktop()
    check_shutdown()
    print("Passed: script syntax, Sway/Waybar integration, Starship TOML, and systemd configuration.")


if __name__ == "__main__":
    main()
