#!/usr/bin/env python3

import ast
import json
import os
import re
import shutil
import subprocess
import tempfile
import tomllib
import xml.etree.ElementTree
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
        name for key, name in workspaces.items() if key not in {"game", "scratch"}
    ]:
        raise SystemExit("Waybar should keep all configured workspaces except Games and Scratch persistent.")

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
    helper = ast.parse((BIN / "executable_waybar-sway-mode").read_text())

    def literal(name):
        return next(
            ast.literal_eval(node.value)
            for node in helper.body
            if isinstance(node, ast.Assign)
            and any(isinstance(target, ast.Name) and target.id == name for target in node.targets)
        )

    icons = literal("ICONS")
    markup = literal("ICON_MARKUP")
    help_rows = literal("HELP")
    unknown = literal("UNKNOWN_ICON")

    def displayed_keys(text):
        result = {}
        for mode, bindings in re.findall(r'^mode "([^"]+)" \{\n(.*?)^\}', text, re.M | re.S):
            keys = []
            for key, action in re.findall(r"^\s*bindsym --to-code (\S+) (.+)$", bindings, re.M):
                if key.lower() == "escape":
                    continue
                command = action.split(", mode ", 1)[0]
                # Space as a Terminal alias is intentionally left out of the popup.
                if key == "space" and (
                    command == "workspace $ws_term"
                    or command == "move container to workspace $ws_term"
                    or command == "exec $term"
                ):
                    continue
                # Shift+letter is shown as the uppercase letter in the popup.
                if key.startswith("Shift+") and len(key) == 7 and key[6].isalpha():
                    key = key[6].upper()
                keys.append("␣" if key == "space" else key)
            result[mode] = keys
        return result

    css = (CONFIG / "waybar/mode-help.css").read_text()
    for selector, expected in (
        ("custom-sway-mode", {"default"} | {mode.lower() for mode in modes}),
        ("mode-help", {mode.lower() for mode in modes}),
    ):
        classes = set(re.findall(rf"#{selector}\.([\w-]+)", css))
        if classes != expected:
            raise SystemExit(f"Sway modes and #{selector} CSS classes differ.")
    if set(icons) != modes | {"default"}:
        raise SystemExit("Sway modes and the Waybar helper icon mappings differ.")
    if set(help_rows) != modes:
        raise SystemExit("Sway modes and the static Waybar help table differ.")
    if set(markup) != set(icons.values()) | {unknown}:
        raise SystemExit("Waybar helper icon markup and icon mappings differ.")
    for mode, keys in displayed_keys(config).items():
        if [row[0] for row in help_rows.get(mode, [])] != keys:
            raise SystemExit(f"Waybar help shortcuts for {mode} differ from Sway bindings.")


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


def check_startup_timeout():
    service = (CONFIG / "systemd/user/desktop-startup.service").read_text()
    match = re.search(r"^TimeoutStartSec=(\d+)(ms|us|ns|min|[smh])$", service, re.M)
    if not match:
        raise SystemExit("desktop-startup.service must set TimeoutStartSec.")
    value, unit = match.groups()
    seconds = int(value) * {"s": 1, "m": 60, "min": 60, "h": 3600, "ms": 1/1000, "us": 1/1000000, "ns": 1/1000000000}[unit]
    if seconds < 240:
        raise SystemExit("desktop-startup.service timeout is too short for the startup waits.")


def check_session_shutdown_coverage():
    target = (CONFIG / "systemd/user/sway-session.target.d/desktop-services.conf").read_text()
    wants = set()
    for line in target.splitlines():
        if line.startswith("Wants="):
            wants.update(line.partition("=")[2].split())

    script = (BIN / "executable_graceful-poweroff").read_text()
    match = re.search(r"^SERVICES=\(\n(.*?)^\)", script, re.M | re.S)
    if not match:
        raise SystemExit("Could not read the SERVICES list in graceful-poweroff.")
    services = set(re.findall(r"^  (\S+)$", match.group(1), re.M))
    # Dunst reports failures, tmux-sessions has no process, desktop-startup is
    # stopped explicitly before the rest of the sequence.
    allowed = {"dunst.service", "tmux-sessions.service", "desktop-startup.service"}
    missing = wants - services - allowed
    if missing:
        raise SystemExit(
            "Session units not covered by graceful-poweroff: " + ", ".join(sorted(missing))
        )

    startup = (BIN / "executable_sway-start-apps").read_text()
    proxy = (CONFIG / "proxychains/proxychains.conf").read_text()
    endpoint = re.search(r"^socks5 127\.0\.0\.1 (\d+)", proxy, re.M)
    if not endpoint:
        raise SystemExit("proxychains.conf has no local SOCKS5 endpoint.")
    port = endpoint.group(1)
    if f"127.0.0.1:{port}" not in startup or f"== {port} ]]" not in startup:
        raise SystemExit("The startup proxy check and proxychains.conf use different ports.")
    if "--socks5-hostname" not in startup or "== 200" not in startup:
        raise SystemExit("Firefox must wait for HTTP 200 through the proxy.")
    if "https://www.youtube.com" not in startup:
        raise SystemExit("The proxy check must use an endpoint blocked without the proxy.")
    if "Workspace is ready." not in startup or "notify_workspace warning " not in startup:
        raise SystemExit("Startup must report readiness and failures with notifications.")
    proxy_failure = startup.split("if wait_for_proxy; then", 1)[1].split("\nfi", 1)[0]
    if "notify_workspace" not in proxy_failure or "launch Firefox" not in proxy_failure:
        raise SystemExit("A proxy failure must warn and still launch Firefox.")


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


def check_notification_badges(plugin_source, icons):
    statuses = {
        "permission.asked": ("approval", "Permission requested"),
        "form.created": ("question", "Input needed"),
        "session.execution.succeeded": ("ready", "Turn complete"),
        "session.execution.failed": ("failed", "Turn failed"),
    }
    notifications = {
        event: (body, icon)
        for event, body, icon in re.findall(
            r'"([^"]+)":\s*\{\s*body:\s*"([^"]+)",\s*icon:\s*"([^"]+)"\s*\}',
            plugin_source,
        )
    }
    if notifications.keys() != statuses.keys():
        raise SystemExit("OpenCode notification badge fixtures do not cover the plugin's events.")

    records, expected_icons = [], []
    for event, (status, legacy_title) in statuses.items():
        body, icon = notifications[event]
        if icon != f"opencode-notif-{status}.svg":
            raise SystemExit(f"OpenCode notification has the wrong icon: {event}")
        records.extend([
            {"app_name": "OpenCode", "summary": event, "body": body},
            {"app_name": "OpenCode", "summary": legacy_title},
        ])
        expected_icons.extend([icon] * 2)

    with tempfile.TemporaryDirectory() as directory:
        home = Path(directory)
        bin_dir = home / ".local/bin"
        bin_dir.mkdir(parents=True)
        (home / "icons").symlink_to(icons, target_is_directory=True)
        (home / "records.json").write_text(json.dumps(records))
        stubs = {
            "notif-db": 'cat "$HOME/records.json"',
            "dunstctl": "printf '0\\n'",
            "fuzzel": 'cat > "$HOME/rows"\nexit 1',
        }
        for name, script in stubs.items():
            path = bin_dir / name
            path.write_text(f"#!/usr/bin/env bash\n{script}\n")
            path.chmod(0o700)
        subprocess.run(
            ["bash", CONFIG / "fuzzel/scripts/executable_notif"],
            env=dict(os.environ, HOME=directory, XDG_CONFIG_HOME=directory,
                     PATH=f"{bin_dir}:{os.environ['PATH']}"),
            check=True, timeout=5,
        )
        rows = (home / "rows").read_text().splitlines()
    rendered_icons = [row.partition("\0icon\x1f")[2] for row in rows]
    if rendered_icons != [str(home / "icons" / icon) for icon in expected_icons]:
        raise SystemExit("Fuzzel rendered incorrect OpenCode badges for current or legacy notification text.")


def check_opencode():
    plugins = CONFIG / "opencode/plugins"
    for path in sorted(plugins.rglob("*.ts")):
        result = subprocess.run(
            ["bun", "build", str(path), "--target=bun", "--outfile=/dev/null",
             "--external=@opencode/plugin", "--external=@opencode/plugin/tui",
             "--external=@opentui/core", "--external=solid-js"],
            capture_output=True, text=True,
        )
        if result.returncode:
            raise SystemExit(f"{path.relative_to(ROOT)}: {result.stderr.rstrip()}")

    icons = CONFIG / "icons"
    required_icons = {"opencode.svg"} | {
        f"opencode-notif-{status}.svg" for status in ("ready", "failed", "question", "approval", "unread")
    }
    paths = sorted(icons.glob("*.svg"))
    missing = required_icons - {path.name for path in paths}
    if missing:
        raise SystemExit("Missing OpenCode icons: " + ", ".join(sorted(missing)))
    # Fuzzel drops content after a nested <svg> and does not render <text>.
    for path in paths:
        root = xml.etree.ElementTree.parse(path).getroot()
        for element in root.iter():
            local = element.tag.rsplit("}", 1)[-1]
            if local == "text":
                raise SystemExit(f"{path.name}: SVG <text> does not render in Fuzzel.")
            if element is not root and local == "svg":
                raise SystemExit(f"{path.name}: nested <svg> is dropped by Fuzzel's icon loader.")

    check_notification_badges((plugins / "dunst-notifications/index.ts").read_text(), icons)
    # cli.json is plain JSON in the source repo (no chezmoi templating).
    cli = json.loads((CONFIG / "opencode/private_cli.json").read_text())
    keybinds = cli["keybinds"]
    assert keybinds["leader"] == "none", "OpenCode leader must stay disabled; Normal mode replaces it."
    assert keybinds["prompt.queue"] == "alt+q,alt+return"
    assert cli["session"]["tps"] is False
    assert cli["diffs"]["view"] == "unified" and cli["diffs"]["single"] is True

    # Behavior tests for the pure vim-prompt helpers (shortcuts, search,
    # editor parsing, tab history, admission tracking). The tmux TUI smoke
    # scenarios live in tools/opencode_tui_smoke.py and are not run here.
    vim_prompt_tests = r"""
      const { shortcuts, searchShortcuts, formatKey, unavailableShortcut } =
        await import("./dot_config/opencode/plugins/vim-prompt/shortcuts.ts");
      const { parseEditorCommand } = await import("./dot_config/opencode/plugins/vim-prompt/editor.ts");
      const { AdmissionTracker } = await import("./dot_config/opencode/plugins/vim-prompt/admissions.ts");
      const { snapshotDraft, restoreDraft } = await import("./dot_config/opencode/plugins/vim-prompt/draft.ts");
      const assert = (condition, message) => { if (!condition) throw new Error(message); };
      const binds = shortcuts.flatMap((shortcut) => shortcut.bind.split(","));
      const commands = shortcuts.map((shortcut) => shortcut.command);
      assert(new Set(binds).size === binds.length, "duplicate shortcut binds");
      assert(new Set(commands).size === commands.length, "duplicate shortcut commands");
      for (const letter of "abcdefghijklmnopqrstuvwxyz") {
        // First message uses the two-key sequence gg by design.
        assert(letter === "g" ? binds.includes("gg") : binds.includes(letter), `missing Normal bind ${letter}`);
        assert(binds.includes(`shift+${letter}`), `missing Normal bind Shift+${letter}`);
      }
      assert(shortcuts.find((s) => s.command === "session.first")?.bind === "gg", "first message must be gg");
      assert(searchShortcuts("t", shortcuts)[0]?.command === "session.timeline", "exact t search");
      assert(searchShortcuts("T", shortcuts)[0]?.command === "terminal-focus", "exact T search");
      assert(searchShortcuts("ctrl+j", shortcuts)[0]?.command === "session.line.down", "chord search");
      assert(searchShortcuts("open timeline", shortcuts)[0]?.command === "session.timeline", "word search");
      assert(formatKey("shift+t") === "T" && formatKey("ctrl+j") === "Ctrl+J", "formatKey");
      assert(unavailableShortcut("session.queued_prompts").includes("No queued"), "queue message");
      assert(unavailableShortcut("terminal-focus").includes("No terminal"), "terminal message");
      assert(JSON.stringify(parseEditorCommand("nvim -u NONE")) === JSON.stringify(["nvim", "-u", "NONE"]), "parse simple");
      assert(JSON.stringify(parseEditorCommand("code --wait")) === JSON.stringify(["code", "--wait"]), "parse code");
      assert(JSON.stringify(parseEditorCommand('"my editor" --flag="a b"')) === JSON.stringify(["my editor", "--flag=a b"]), "parse quotes");
      assert(JSON.stringify(parseEditorCommand("a\\ b c")) === JSON.stringify(["a b", "c"]), "parse escape");
      let threw = false;
      try { parseEditorCommand('"unterminated'); } catch { threw = true; }
      assert(threw, "unclosed quote must throw");
      assert(searchShortcuts("H", shortcuts)[0]?.command === "first-tab", "exact H search");
      assert(searchShortcuts("L", shortcuts)[0]?.command === "last-tab", "exact L search");
      const tracker = new AdmissionTracker();
      tracker.observe("s", [], false, {});
      tracker.observe("s", [{ id: "1", type: "user" }], true, {});
      await Promise.resolve();
      assert(tracker.take("s", "1")?.ready === true, "local admission ready after microtask");
      const remote = new AdmissionTracker();
      remote.observe("s", [{ id: "9", type: "user" }], false, {});
      assert(remote.take("s", "9") === undefined, "remote admission ignored");
      const created = [];
      const mockInput = {
        plainText: "hi @file.txt [Pasted]",
        editBuffer: { stringIndexToCellOffset: (index) => index },
        getTextRange: (start, end) => mockInput.plainText.slice(start, end),
        extmarks: {
          getTypeId: () => 7,
          getAllForTypeId: () => [
            { id: 1, start: 3, end: 12, data: { file: { uri: "file:///file.txt" } }, styleId: 42 },
            { id: 2, start: 13, end: 21, data: { pasted: "payload text", label: "[Pasted]" }, styleId: 43 },
          ],
          create: (options) => { created.push(options); return created.length; },
        },
        replaceText(text) { mockInput.plainText = text; },
        gotoBufferEnd() {},
        insertText() { mockInput.synced = true; },
        deleteCharBackward() {},
      };
      const snapshot = snapshotDraft(mockInput);
      assert(snapshot.expanded === "hi @file.txt payload text", `expanded draft: ${snapshot.expanded}`);
      assert(snapshot.mentions.length === 1 && snapshot.mentions[0].label === "@file.txt", "mention snapshot");
      restoreDraft(mockInput, "hi @file.txt changed", snapshot.mentions);
      assert(mockInput.plainText === "hi @file.txt changed", "restore replaces text");
      assert(created.length === 1 && created[0].start === 3 && created[0].end === 12, "mention recreated");
      assert(created[0].data.file.uri === "file:///file.txt", "mention data preserved");
      assert(mockInput.synced === true, "restore forces host sync");
      console.log("vim-prompt helpers passed");
    """
    result = subprocess.run(["bun", "-e", vim_prompt_tests], cwd=ROOT, capture_output=True, text=True)
    if result.returncode:
        raise SystemExit(f"vim-prompt helper tests failed: {result.stderr.rstrip()}")


def main():
    required = ("bash", "zsh", "luajit", "sway", "systemd-analyze", "bun", "jq")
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
    check_startup_timeout()
    check_session_shutdown_coverage()
    check_opencode()
    print("Passed: script syntax, Sway/Waybar and OpenCode integration, Starship TOML, and systemd configuration.")


if __name__ == "__main__":
    main()
