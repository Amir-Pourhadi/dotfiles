local wezterm = require("wezterm")
local config = wezterm.config_builder()
config:set_strict_mode(true)

-- ----- Startup -----
-- Use a fresh tmux client even when launched from inside a tmux pane.
config.default_prog = {
	"env",
	"-u",
	"TMUX",
	"-u",
	"TMUX_PANE",
	"tmux",
	"new-session",
	"-A",
	"-s",
	"system",
	"-n",
	"shell",
}

-- ----- Window -----
config.enable_tab_bar = false
config.window_decorations = "NONE"
config.adjust_window_size_when_changing_font_size = false
config.window_padding = { left = 0, right = 0, top = 0, bottom = 0 }
-- Balance the leftover pixels when the window cannot fit another full cell.
config.window_content_alignment = { horizontal = "Center", vertical = "Center" }

-- ----- Font -----
config.font = wezterm.font_with_fallback({
	"Maple Mono NF",
	"Vazir Code",
	"Noto Color Emoji",
})
config.font_size = 16

-- ----- Text Direction -----
config.bidi_enabled = true
config.bidi_direction = "AutoLeftToRight"

-- ----- Colors -----
config.color_scheme = "Catppuccin Mocha"
config.colors = {
	background = "#000000",
	-- ANSI order: black, red, green, yellow, blue, magenta, cyan, white.
	ansi = { "#313244", "#ff5f68", "#7cdb76", "#ffc14d", "#7daeff", "#ef81e4", "#4ddbc5", "#bac2de" },
	brights = { "#6c7086", "#ff7d85", "#a3f489", "#ffe071", "#a2c6ff", "#ffa1ef", "#76f5e1", "#f5e0dc" },
}
config.window_background_opacity = 0.88

-- ----- Keybindings -----
config.keys = {
	{
		key = "Enter",
		mods = "CTRL|SHIFT",
		action = wezterm.action.SpawnCommandInNewWindow({
			args = { "env", "-u", "TMUX", "-u", "TMUX_PANE", "zsh" },
		}),
	},
}

return config
