-- ----- Lazy.nvim Bootstrap -----

local lazypath = vim.fn.stdpath("data") .. "/lazy/lazy.nvim"
if not vim.uv.fs_stat(lazypath) then
  local repo = "https://github.com/folke/lazy.nvim.git"

  local output = vim.fn.system({
    "git",
    "clone",
    "--filter=blob:none",
    "--branch=stable",
    repo,
    lazypath,
  })
  if vim.v.shell_error ~= 0 then
    error("Could not install lazy.nvim:\n" .. output)
  end
end

vim.opt.rtp:prepend(lazypath)

-- ----- Plugin Specifications -----

local spec = {
  { import = "plugins.coding" },
  { import = "plugins.editor" },
  { import = "plugins.git" },
  { import = "plugins.lsp" },
  { import = "plugins.ui" },
  { import = "plugins.workflow" },
}

-- ----- Lazy.nvim Setup -----

require("lazy").setup({
  spec = spec,

  defaults = {
    lazy = true,
  },

  install = {
    colorscheme = { "catppuccin-mocha" },
  },

  ui = {
    border = "rounded",
  },

  checker = {
    enabled = false,
    notify = false,
  },

  change_detection = {
    notify = false,
  },
})
