#!/usr/bin/env python3
"""Optional tmux integration smoke tests for the vim-prompt plugin.

Runs an isolated OpenCode 2.7.0 TUI (fixture model server, temp HOME) and
drives it with tmux. Usage: python3 tools/opencode_tui_smoke.py [guide|safety|shell|recall|
 toast|split|split-slash|metadata|paste|queue|tabs|diff|rails|inbox|notifications|variant|reject-first|interrupt|baseline]
With no argument it runs the full default scenario. Not run by tools/check.py.
"""

import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VERSION = "2.7.0"


class Model(BaseHTTPRequestHandler):
    def do_POST(self):
        request = self.rfile.read(int(self.headers["Content-Length"]))
        if b"fixture slow turn" in request and b"fixture queued prompt" not in request:
            time.sleep(4)
        text = "Fixture response."
        if b"fixture second send" in request:
            lines = [f"Transcript line {i:02}" for i in range(1, 41)]
            lines[27] = "BehindToast " * 12
            text = "\n\n".join([*lines, "Fixture response."])
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()
        chunks = [({"role": "assistant", "content": text}, None), ({}, "stop")]
        if b"fixture reasoning" in request:
            chunks.insert(0, ({"role": "assistant", "reasoning_content": "Visible fixture reasoning."}, None))
        for delta, reason in chunks:
            chunk = {
                "id": "chatcmpl-fixture",
                "object": "chat.completion.chunk",
                "created": 1,
                "model": "fixture",
                "choices": [{"index": 0, "delta": delta, "finish_reason": reason}],
            }
            self.wfile.write(f"data: {json.dumps(chunk)}\n\n".encode())
        self.wfile.write(b"data: [DONE]\n\n")

    def log_message(self, *_):
        pass


server = ThreadingHTTPServer(("127.0.0.1", 0), Model)
threading.Thread(target=server.serve_forever, daemon=True).start()
scratch = Path("/tmp/opencode")
scratch.mkdir(exist_ok=True)
temporary = tempfile.TemporaryDirectory(prefix="vim-prompt-", dir=scratch)
root = Path(temporary.name)
config = root / "config/opencode"
config.mkdir(parents=True)
if "baseline" not in sys.argv:
    for plugin in (ROOT / "dot_config/opencode/plugins").iterdir():
        if plugin.name == "session-inbox" and "inbox" not in sys.argv \
                and "notifications" not in sys.argv:
            continue
        if plugin.name == "dunst-notifications" and "notifications" not in sys.argv:
            continue
        if (plugin / "tui.ts").is_file() or (plugin / "index.ts").is_file():
            shutil.copytree(plugin, config / "plugins" / plugin.name)
shutil.copytree(ROOT / "dot_config/opencode/themes", config / "themes")
cli = json.loads((ROOT / "dot_config/opencode/private_cli.json").read_text())
cli["attention"]["sound"] = False
cli["session"]["thinking"] = "show"
cli["session"]["verbosity"] = "high"
(config / "cli.json").write_text(json.dumps(cli))
(config / "opencode.json").write_text(json.dumps({
    "model": "fixture/fixture",
    "small_model": "fixture/fixture",
    "providers": {
        "fixture": {
            "name": "Fixture",
            "package": "@opencode/ai/providers/openai-compatible",
            "settings": {"baseURL": f"http://127.0.0.1:{server.server_port}/v1", "apiKey": "fixture"},
            "models": {"fixture": {"name": "Fixture", "limit": {"context": 8192, "output": 1024}, "variants": [{"id": "low", "settings": {"reasoningEffort": "low"}}, {"id": "high", "settings": {"reasoningEffort": "high"}}]}},
        },
    },
}))
test_hook = config / "plugins/reject-fixture"
test_hook.mkdir(parents=True)
(test_hook / "index.ts").write_text("""
import { Plugin } from "@opencode/plugin"
export default Plugin.define({
  id: "fixture.reject",
  async setup(context) {
    await context.session.hook("prompt", ({prompt}) => {
      if (prompt.text === "fixture deliberate rejection") throw Error("Rejected by fixture")
    })
  },
})
""")
project = root / "project"
project.mkdir()
if "diff" in sys.argv:
    subprocess.run(["git", "init", "-q", str(project)], check=True)
    (project / "fixture-diff.txt").write_text("fixture diff line\n")
    subprocess.run(["git", "-C", str(project), "add", "-N", "fixture-diff.txt"], check=True)
env = {
    "PATH": os.environ["PATH"],
    "HOME": str(root),
    "XDG_CONFIG_HOME": str(root / "config"),
    "XDG_DATA_HOME": str(root / "data"),
    "XDG_STATE_HOME": str(root / "state"),
    "XDG_CACHE_HOME": str(root / "cache"),
    "COLORTERM": "truecolor",
    "VISUAL": "nvim --clean -n",
}
if "inbox" in sys.argv or "notifications" in sys.argv:
    runtime = root / "run"
    runtime.mkdir(mode=0o700)
    env["XDG_RUNTIME_DIR"] = str(runtime)
if "notifications" in sys.argv:
    bin_dir = root / "bin"
    bin_dir.mkdir()
    env["PATH"] = f"{bin_dir}:{env['PATH']}"
    notify = bin_dir / "notify-send"
    notify.write_text(
        "#!/usr/bin/env python3\n"
        "import sys\n"
        "from pathlib import Path\n"
        "with (Path.home() / 'notifications').open('a') as log:\n"
        "    log.write('\\n'.join(sys.argv[1:]) + '\\n')\n"
    )
    notify.chmod(0o700)
socket = f"vim-prompt-{os.getpid()}"
composer = "Build · Fixture Fixture"
normal_mode = "\U000f0633"


def tmux(*args):
    return subprocess.check_output(["tmux", "-L", socket, *args], text=True)


def wait(label, predicate, *, target=None):
    pane = ("-t", target) if target else ()
    for _ in range(120):
        screen = tmux("capture-pane", "-ep", *pane)
        plain = re.sub(r"\x1b\[[0-?]*[ -/]*[@-~]", "", screen)
        if predicate(plain):
            return plain
        time.sleep(0.1)
    raise AssertionError(f"{label}\n{tmux('capture-pane', '-p', *pane)}")


cmd = shlex.join([
    *[f"{key}={value}" for key, value in env.items()],
    shutil.which("opencode"), "--standalone", str(project),
])
launch = 'env -i TMUX="$TMUX" TMUX_PANE="$TMUX_PANE" ' + cmd
width = "150" if "diff" in sys.argv else "110"
tmux("-f", "/dev/null", "new-session", "-d", "-x", width, "-y", "32", launch)
try:
    if "baseline" in sys.argv:
        wait("baseline startup", lambda s: "Fixture Fixture" in s)
        tmux("send-keys", "-l", "fixture first send")
        wait("baseline draft", lambda s: "fixture first send" in s)
        tmux("send-keys", "Enter")
        wait("baseline send", lambda s: "Fixture response." in s)
        sys.exit(0)
    wait("normal", lambda s: VERSION in s and normal_mode in s and "Ask anything" not in s and composer not in s)
    if "paste" in sys.argv:
        tmux("send-keys", "i")
        wait("insert before pasting", lambda s: composer in s)
        paste = root / "paste.txt"
        paste.write_text("fixture first line\nfixture second line\nfixture third line")
        tmux("load-buffer", str(paste))
        tmux("paste-buffer", "-dpr")
        chip = "[Pasted ~3 lines]"
        wait("multiline paste is folded into a chip", lambda s: chip in s)
        line = next(line for line in tmux("capture-pane", "-ep").splitlines() if chip in line)
        assert "\x1b[38;2;249;226;175m" in line and "\x1b[48;2;45;39;26m" in line, repr(line)
        tmux("send-keys", "Escape")
        wait("the paste chip stays visible in Normal mode", lambda s: chip in s and normal_mode in s)
        print("Multiline paste uses the high-contrast chip in the composer.")
        sys.exit(0)
    if "inbox" in sys.argv:
        wait("the session-inbox TUI plugin registers its focus socket",
             lambda s: any(runtime.glob("opencode-focus-*/tab.sock")))
        print("The session-inbox TUI plugin registered its focus socket.")
        sys.exit(0)
    if "notifications" in sys.argv:
        tmux("send-keys", "i")
        wait("insert before notification fixture send", lambda s: composer in s)
        tmux("send-keys", "-l", "fixture first send")
        tmux("send-keys", "Enter")
        notification_log = root / "notifications"
        wait("the server plugin reports the completed turn", lambda s:
             "Fixture response." in s and notification_log.is_file() and
             "Response ready" in notification_log.read_text())
        tmux("send-keys", "i")
        wait("insert before second notification fixture send", lambda s: composer in s)
        tmux("send-keys", "-l", "fixture same session")
        tmux("send-keys", "Enter")
        wait("the server reports a second completion", lambda _:
             notification_log.read_text().count("Response ready") == 2)
        tags = [line for line in notification_log.read_text().splitlines() if "x-dunst-stack-tag" in line]
        assert len(tags) == 2 and tags[0] == tags[1], tags
        assert any(runtime.glob("opencode-focus-*/tab.sock")), "the TUI focus plugin did not start"
        print("Repeated completions share a Dunst tag, and the TUI registered its focus socket.")
        sys.exit(0)
    if "rails" in sys.argv:
        tmux("send-keys", "i")
        wait("insert before reasoning fixture", lambda s: composer in s)
        tmux("send-keys", "-l", "fixture reasoning")
        tmux("send-keys", "Enter")
        wait("thinking appears with its rail", lambda s:
             any("┃" in line and "Visible fixture reasoning." in line for line in s.splitlines()))
        line = next(line for line in tmux("capture-pane", "-ep").splitlines() if "Visible fixture reasoning." in line)
        assert "\x1b[38;2;108;112;134m┃" in line, repr(line)
        tmux("send-keys", "Z")
        wait("Z collapses thinking", lambda s: "Visible fixture reasoning." not in s and "Fixture response." in s)
        assert json.loads((config / "cli.json").read_text())["session"]["thinking"] == "hide"
        tmux("send-keys", "Z")
        wait("Z restores the thinking rail", lambda s:
             any("┃" in line and "Visible fixture reasoning." in line for line in s.splitlines()))
        assert json.loads((config / "cli.json").read_text())["session"]["thinking"] == "show"
        print("Thinking rails survive the Z visibility toggle, and both settings are saved.")
        sys.exit(0)
    if "recall" in sys.argv:
        tmux("send-keys", "i")
        wait("insert for recall send", lambda s: composer in s)
        tmux("send-keys", "-l", "fixture recall me")
        wait("recall draft", lambda s: "fixture recall me" in s and composer in s)
        tmux("send-keys", "Enter")
        wait("recall send returns to normal", lambda s: "Fixture response." in s and composer not in s)
        tmux("send-keys", "Up")
        wait("Up recalls previous prompt in insert", lambda s: "fixture recall me" in s and composer in s)
        tmux("send-keys", "Down")
        # Host history-next is a no-op at the newest entry; the recalled
        # prompt stays for editing or clearing with Ctrl+U.
        wait("Down at newest entry keeps recalled prompt", lambda s: "fixture recall me" in s and composer in s)
        print("Normal-mode Up recalled the previous prompt into Insert.")
        sys.exit(0)
    if "shell" in sys.argv:
        tmux("send-keys", "-l", "!")
        wait("! enters shell mode", lambda s: "Shell" in s and "Run a command" in s)
        tmux("send-keys", "-l", "echo fixture-shell-out")
        tmux("send-keys", "Enter")
        wait("shell command output", lambda s: "fixture-shell-out" in s)
        print("Normal-mode ! entered shell mode and ran the command.")
        sys.exit(0)
    if "interrupt" in sys.argv:
        tmux("send-keys", "i")
        wait("insert before slow send", lambda s: composer in s)
        tmux("send-keys", "-l", "fixture slow turn")
        tmux("send-keys", "Enter")
        wait("slow turn is running in Normal", lambda s:
             normal_mode in s and composer not in s and "esc interrupt" in s)
        tmux("send-keys", "i")
        wait("insert while running", lambda s: composer in s and normal_mode not in s)
        tmux("send-keys", "Escape")
        wait("Escape returns to Normal without arming", lambda s:
             normal_mode in s and composer not in s and "esc interrupt" in s)
        tmux("send-keys", "Escape")
        wait("first Normal Escape arms the interrupt", lambda s:
             normal_mode in s and composer not in s and "esc again to interrupt" in s)
        tmux("send-keys", "Escape")
        wait("second Normal Escape interrupts and restores the draft", lambda s:
             normal_mode in s and composer in s and "fixture slow turn" in s and "esc interrupt" not in s)
        print("Escape returned to Normal; two more presses armed and confirmed the interrupt.")
        sys.exit(0)
    if "variant" in sys.argv:
        tmux("send-keys", "i")
        wait("insert for variant session", lambda s: composer in s)
        tmux("send-keys", "-l", "fixture first send")
        tmux("send-keys", "Enter")
        wait("variant session created", lambda s: "Fixture response." in s and composer not in s)
        tmux("send-keys", "M")
        wait("variant list is ready", lambda s:
             "Select variant" in s and "low" in s and
             any("┃" in line and "Default" in line for line in s.splitlines()))
        tmux("send-keys", "-l", "j")
        wait("j moves variant selection", lambda s:
             any("┃" in line and "low" in line for line in s.splitlines()))
        tmux("send-keys", "-l", "k")
        wait("k moves variant selection back", lambda s:
             any("┃" in line and "Default" in line for line in s.splitlines()))
        tmux("send-keys", "q")
        wait("q closes variant picker", lambda s: "Select variant" not in s)
        print("Variant picker: j/k move without a search input, q closes.")
        sys.exit(0)
    if "safety" in sys.argv:
        tmux("send-keys", "q")
        wait("q explains empty queue", lambda s: "No queued messages." in s)
        wait("empty-queue toast dismisses", lambda s: "No queued messages." not in s)
        tmux("send-keys", "i")
        wait("insert for stash source", lambda s: composer in s)
        tmux("send-keys", "-l", "fixture stash source")
        wait("stash source draft", lambda s: "fixture stash source" in s and composer in s)
        tmux("send-keys", "Escape")
        wait("normal shows stash source draft", lambda s: "fixture stash source" in s and normal_mode in s)
        tmux("send-keys", "s")
        tmux("send-keys", "i")
        wait("insert for current draft", lambda s: composer in s and "fixture stash source" not in s)
        tmux("send-keys", "-l", "fixture current draft")
        wait("current draft", lambda s: "fixture current draft" in s and composer in s)
        tmux("send-keys", "Escape")
        wait("normal shows current draft", lambda s: "fixture current draft" in s and normal_mode in s)
        tmux("send-keys", "p")
        wait("stash pop asks before replacing", lambda s: "Replace current draft?" in s)
        tmux("send-keys", "Left")
        tmux("send-keys", "Enter")
        wait("cancelled stash pop", lambda s: "Replace current draft?" not in s)
        tmux("send-keys", "i")
        wait("cancel keeps current draft", lambda s:
             "fixture current draft" in s and composer in s and normal_mode not in s)
        tmux("send-keys", "Escape")
        wait("normal before confirmed pop", lambda s: "fixture current draft" in s and normal_mode in s)
        tmux("send-keys", "p")
        wait("stash pop asks again", lambda s: "Replace current draft?" in s)
        tmux("send-keys", "Enter")
        tmux("send-keys", "i")
        wait("confirmed stash pop replaces draft", lambda s:
             "fixture stash source" in s and "fixture current draft" not in s and composer in s)
        print("Empty queue explains itself; stash pop cancels safely and confirms replacement.")
        sys.exit(0)
    if "metadata" in sys.argv:
        (project / "fixture.txt").write_text("fixture file content\n")
        tmux("send-keys", "i")
        wait("insert for mention", lambda s: composer in s)
        tmux("send-keys", "-l", "@fixture")
        wait("file completion", lambda s: "fixture.txt" in s)
        tmux("send-keys", "Enter")
        wait("mention selected", lambda s: "@fixture.txt" in s and composer in s)
        tmux("send-keys", "-l", " please review")
        wait("mention draft", lambda s: "please review" in s and composer in s)
        tmux("send-keys", "Escape")
        wait("normal shows mention draft", lambda s: "@fixture.txt" in s and normal_mode in s)
        tmux("send-keys", "e")
        for _ in range(90):
            panes = tmux("list-panes", "-F", "#{pane_id} #{pane_current_command}").splitlines()
            if len(panes) == 2 and panes[1].endswith(" nvim") and \
                    "@fixture.txt" in tmux("capture-pane", "-p", "-t", panes[1].split()[0]):
                break
            time.sleep(.1)
        else:
            raise AssertionError(f"split editor missing for tracked draft: {panes}\n" + tmux("capture-pane", "-p"))
        second = panes[1].split()[0]
        tmux("send-keys", "-t", second, "-l", " edited")
        tmux("send-keys", "-t", second, "C-c", ":wq", "Enter")
        wait("tracked draft sent on save", lambda s:
             "@fixture.txt" in s and "please review edited" in s and "Fixture response." in s
             and normal_mode in s and composer not in s)
        print("Tracked @file draft opened in the split editor and sent on save.")
        sys.exit(0)
    if "split" in sys.argv or "split-slash" in sys.argv:
        tmux("send-keys", "i")
        wait("insert", lambda s: composer in s)
        tmux("send-keys", "-l", "fixture split draft")
        wait("draft", lambda s: "fixture split draft" in s)
        tmux("send-keys", "Escape")
        wait("normal shows split draft", lambda s: "fixture split draft" in s and normal_mode in s)
        tmux("send-keys", "s")
        tmux("send-keys", "i")
        wait("s works in normal", lambda s: composer in s and "fixture split draft" not in s)
        tmux("send-keys", "Escape")
        wait("normal before restore", lambda s: normal_mode in s and composer not in s)
        tmux("send-keys", "p")
        wait("stashed draft restored", lambda s: "fixture split draft" in s and normal_mode in s)
        if "split-slash" in sys.argv:
            tmux("send-keys", "s")
            wait("stash clears before opening /editor", lambda s: "fixture split draft" not in s and composer not in s)
            tmux("send-keys", "/")
            wait("slash completion is ready", lambda s: "/agents" in s)
            tmux("send-keys", "-l", "editor")
            wait("editor slash completion", lambda s: s.count("/editor") >= 2)
            tmux("send-keys", "Enter")
        else:
            tmux("send-keys", "e")
        for _ in range(90):
            panes = tmux("list-panes", "-F", "#{pane_id} #{pane_top} #{pane_width} #{pane_current_command}").splitlines()
            if (len(panes) == 2 and panes[1].endswith(" nvim") and
                    ("split-slash" in sys.argv or
                     "fixture split draft" in tmux("capture-pane", "-p", "-t", panes[1].split()[0]))):
                break
            time.sleep(.1)
        else:
            raise AssertionError(f"bottom pane missing: {panes}\n" + tmux("capture-pane", "-p"))
        first, second = [line.split() for line in panes]
        assert int(second[1]) > int(first[1]) and second[2] == first[2], panes
        if "split-slash" not in sys.argv:
            assert "fixture split draft" in tmux("capture-pane", "-p", "-t", second[0])
        assert first[-1] == "opencode", panes
        wait("composer hides while the split is open", lambda s: composer not in s, target=first[0])
        if "split-slash" not in sys.argv:
            tmux("send-keys", "-t", first[0], "i")
            wait("OpenCode responds while the draft is open in Neovim", lambda s:
                 "fixture split draft" in s and composer in s, target=first[0])
            tmux("send-keys", "-t", first[0], "Escape")
            wait("composer hides again", lambda s: composer not in s, target=first[0])
            # Give the size sampler one interval on each side of the resize.
            time.sleep(.3)
            tmux("resize-pane", "-t", second[0], "-y", "15")
            time.sleep(.3)
        wait("editor opens in Insert mode", lambda s: "-- INSERT --" in s, target=second[0])
        tmux("send-keys", "-t", second[0], "-l", " edited")
        # A plain save closes the editor pane and imports the draft.
        tmux("send-keys", "-t", second[0], "C-c", ":w", "Enter")
        expected = "edited" if "split-slash" in sys.argv else "fixture split draft edited"
        wait("saved draft is sent and returns to Normal", lambda s:
             expected in s and "Fixture response." in s and normal_mode in s and composer not in s, target=first[0])
        if "split-slash" not in sys.argv:
            tmux("new-window", launch)
            wait("fresh TUI opens in Normal mode", lambda s: normal_mode in s)
            tmux("send-keys", "e")
            for _ in range(60):
                heights = tmux("list-panes", "-F", "#{pane_height}").splitlines()
                if len(heights) == 2:
                    break
                time.sleep(.1)
            assert heights == ["16", "15"], f"fresh TUI did not reuse the resized editor: {heights}"
        print("Direct shortcuts work in Normal mode; Neovim opened below live OpenCode and sent the edited draft on save.")
        sys.exit(0)
    if "reject-first" in sys.argv:
        tmux("send-keys", "i")
        wait("insert", lambda s: composer in s)
        tmux("send-keys", "-l", "fixture deliberate rejection")
        wait("draft before rejection", lambda s: composer in s and "fixture deliberate rejection" in s)
        tmux("send-keys", "Enter")
        log = root / "data/opencode/log/opencode.log"
        wait("first rejected send restores insert", lambda s: "Rejected by fixture" in log.read_text() and
             "fixture deliberate rejection" in s and composer in s)
        print("Rejected first send returned home in Insert mode with its draft.")
        sys.exit(0)
    tmux("send-keys", "i")
    wait("insert has no mode label", lambda s: composer in s and normal_mode not in s and "Insert" not in s)
    tmux("send-keys", "-l", "draft-text-for-vim-test")
    wait("draft", lambda s: "draft-text-for-vim-test" in s)
    tmux("send-keys", "Escape")
    wait("escape shows draft with footer", lambda s:
         "draft-text-for-vim-test" in s and composer in s and normal_mode in s)
    tmux("send-keys", "Enter")
    tmux("send-keys", "i")
    wait("normal enter preserves draft", lambda s: "draft-text-for-vim-test" in s and composer in s and normal_mode not in s)
    tmux("send-keys", "C-u")
    wait("clear draft", lambda s: "draft-text-for-vim-test" not in s and composer in s)
    tmux("send-keys", "Escape")
    wait("normal after editing", lambda s: composer not in s)
    tmux("send-keys", "/")
    wait("slash completion", lambda s: "/agents" in s and composer in s)
    tmux("send-keys", "Escape")
    wait("dismiss completion first", lambda s: "/agents" not in s and composer in s)
    tmux("send-keys", "Escape")
    wait("escape from insert keeps slash draft", lambda s: normal_mode in s)
    tmux("send-keys", "i", "C-u")
    tmux("send-keys", "-l", "fixture first send")
    wait("draft before first send", lambda s: "fixture first send" in s and composer in s)
    tmux("send-keys", "Enter")
    wait("first send opens session in normal", lambda s: composer not in s and "Fixture response." in s)
    tmux("send-keys", "i")
    tmux("send-keys", "-l", "fixture second send")
    wait("insert in session", lambda s: composer in s and "fixture second send" in s)
    tmux("send-keys", "Enter")
    wait("existing session returns to normal after send", lambda s: composer not in s and "Transcript line 40" in s)
    tmux("send-keys", "g", "g")
    wait("gg reaches top", lambda s: "fixture first send" in s and "Transcript line 40" not in s)
    tmux("send-keys", "C-d")
    wait("half page scroll", lambda s: "fixture first send" not in s and "Transcript line 40" not in s)
    tmux("send-keys", "G")
    hidden = wait("G reaches bottom", lambda s: "Transcript line 40" in s)
    tmux("send-keys", "i")
    visible = wait("insert at transcript bottom", lambda s: composer in s and "Transcript line 40" in s)
    assert hidden.count("Transcript line ") > visible.count("Transcript line "), (hidden, visible)
    tmux("send-keys", "Escape")
    wait("normal after viewport check", lambda s: composer not in s)
    if "toast" in sys.argv:
        tmux("send-keys", "q")
        screen = wait("empty queue toast over transcript", lambda s: "No queued messages." in s)
        lines = screen.splitlines()
        message_row = next(i for i, line in enumerate(lines) if "No queued messages." in line)
        for row in range(message_row - 1, message_row + 2):
            line = lines[row]
            start, end = line.find("┃"), line.rfind("┃")
            assert start >= 0 and end > start, (row, line)
            assert "BehindToast" not in line[start:end + 1], (row, line)
        print("Toast clears the long transcript line directly behind it.")
        sys.exit(0)
    tmux("send-keys", "t")
    wait("t opens timeline", lambda s: "Search timeline" in s)
    tmux("send-keys", "Escape")
    wait("timeline closes", lambda s: "Search timeline" not in s)
    tmux("send-keys", "Space")
    guide = wait("space opens the centered guide", lambda s:
        any(abs(line.find("Shortcuts") - (int(width) - 60) // 2 - 5) <= 2 for line in s.splitlines()) and
        "Search actions or keys" in s and "Draft" in s and "Enter Insert mode" in s)
    assert "Normal-mode shortcuts" not in guide
    if "guide" in sys.argv:
        tmux("send-keys", "Space")
        wait("Space closes while browsing", lambda s: "Shortcuts" not in s)
        tmux("send-keys", "Space")
        wait("Space opens again", lambda s: "Shortcuts" in s)
        tmux("send-keys", "/")
        tmux("send-keys", "-l", "/t")
        wait("/t ranks timeline first", lambda s:
             any("┃" in line and "Open timeline" in line for line in s.splitlines()))
        tmux("send-keys", "C-u")
        tmux("send-keys", "-l", "/j")
        wait("/j ranks scroll first", lambda s:
             any("┃" in line and "Scroll down one line" in line for line in s.splitlines()))
        tmux("send-keys", "C-u")
        tmux("send-keys", "-l", "open")
        tmux("send-keys", "Space")
        tmux("send-keys", "-l", "timeline")
        wait("Space types into focused search", lambda s: "open timeline" in s and "Shortcuts" in s)
        tmux("send-keys", "Escape")
        # A bare Escape must reach the terminal parser before the next key.
        time.sleep(.15)
        tmux("send-keys", "Space")
        wait("Space closes after leaving search", lambda s: "Shortcuts" not in s)
        tmux("send-keys", "Space")
        wait("guide reopens", lambda s: "Search actions or keys" in s)
        tmux("send-keys", "i")
        tmux("send-keys", "-l", "nonexistent-fixture-shortcut")
        wait("the guide shows an empty search result", lambda s: "No results found" in s)
        tmux("send-keys", "Escape")
        time.sleep(.15)
        tmux("send-keys", "Space")
        wait("Escape returns to browsing even without matches", lambda s: "Shortcuts" not in s)
        print("Slash keybind search ranks timeline/scroll first; Space toggles browsing and types while searching.")
        sys.exit(0)
    tmux("send-keys", "Space")
    wait("guide closes", lambda s: "Shortcuts" not in s)
    tmux("send-keys", "T")
    wait("T reaches last user message", lambda s: "fixture second send" in s and "Transcript line 40" not in s)
    tmux("send-keys", "G")
    wait("return to transcript bottom", lambda s: "Transcript line 40" in s)
    if "diff" in sys.argv:
        before = (config / "cli.json").read_bytes()
        tmux("send-keys", "d")
        wait("d opens the full-screen diff", lambda s: "fixture diff line" in s and "Transcript line 40" not in s)
        tmux("send-keys", "f")
        wait("f docks the diff and shows the transcript", lambda s: "fixture diff line" in s and "Transcript line 40" in s)
        assert (config / "cli.json").read_bytes() == before, "the diff toggle changed cli.json"
        print("The diff opens full screen and docks without changing cli.json.")
        sys.exit(0)
    if "tabs" in sys.argv:
        tmux("send-keys", "n")
        wait("n opens new session prompt", lambda s: "Transcript line 40" not in s)
        tmux("send-keys", "i")
        wait("insert in second tab", lambda s: composer in s)
        tmux("send-keys", "-l", "fixture other tab")
        wait("second tab draft", lambda s: "fixture other tab" in s and composer in s)
        tmux("send-keys", "Enter")
        wait("second tab response", lambda s: "fixture other tab" in s and "Build · Fixture ·" in s and composer not in s)
        tmux("send-keys", "H")
        wait("H jumps to first tab", lambda s: "Transcript line 40" in s)
        tmux("send-keys", "L")
        wait("L jumps to last tab", lambda s: "fixture other tab" in s and "Transcript line 40" not in s)
        print("H and L jumped to the first/last tab.")
        sys.exit(0)
    if "queue" in sys.argv:
        tmux("send-keys", "i")
        wait("insert before queue", lambda s: composer in s)
        tmux("send-keys", "-l", "fixture slow turn")
        wait("slow prompt draft", lambda s: composer in s and "fixture slow turn" in s)
        tmux("send-keys", "Enter")
        wait("slow turn started", lambda s: composer not in s and "fixture slow turn" in s)
        tmux("send-keys", "i")
        wait("insert for queued draft", lambda s: composer in s)
        tmux("send-keys", "-l", "fixture queued prompt")
        wait("queued draft typed", lambda s: "fixture queued prompt" in s and composer in s)
        tmux("send-keys", "M-q")
        wait("Alt+q clears the composer", lambda s: composer not in s)
        tmux("send-keys", "q")
        wait("q opens queued prompts", lambda s: "fixture queued prompt" in s)
        print("Alt+q queued the draft and q opened the queue.")
        sys.exit(0)
    for level in ("low", "medium", "high"):
        tmux("send-keys", "z")
        wait(f"z saves {level} verbosity", lambda _:
             json.loads((config / "cli.json").read_text())["session"]["verbosity"] == level)
    tmux("send-keys", "C-p")
    wait("palette stays centered", lambda s:
        any(0 <= line.find("Search") < 42 for line in s.splitlines()) and composer not in s)
    tmux("send-keys", "Escape")
    wait("palette returns to normal", lambda s: "Search" not in s and composer not in s)
    tmux("send-keys", "i")
    tmux("send-keys", "-l", "fixture deliberate rejection")
    tmux("send-keys", "Enter")
    log = root / "data/opencode/log/opencode.log"
    wait("rejected send stays in insert", lambda s: "Rejected by fixture" in log.read_text() and
         "fixture deliberate rejection" in s and composer in s)
    tmux("send-keys", "Escape")
    wait("normal after failed send", lambda s: "fixture deliberate rejection" in s and normal_mode in s)
    tmux("send-keys", "s")
    tmux("send-keys", "i")
    wait("normal stash clears prompt", lambda s: "fixture deliberate rejection" not in s and composer in s)
    tmux("send-keys", "Escape")
    wait("normal before stash pop", lambda s: normal_mode in s and composer not in s)
    tmux("send-keys", "p")
    wait("stashed draft restored", lambda s: "fixture deliberate rejection" in s and normal_mode in s)
    tmux("send-keys", "i")
    wait("normal stash and restore", lambda s: "fixture deliberate rejection" in s and composer in s)
    tmux("send-keys", "C-x")
    tmux("send-keys", "-l", " kept typing")
    wait("Ctrl+x is no longer a prefix", lambda s: "fixture deliberate rejection kept typing" in s and composer in s)
    print(f"OpenCode {VERSION}: modes, draft, slash completion, send, rejection, scrolling, palette, and stash passed.")
finally:
    subprocess.run(["tmux", "-L", socket, "kill-server"], capture_output=True)
    server.shutdown()
    temporary.cleanup()
