-- ----- Completion -----

return {
  "saghen/blink.cmp",

  dependencies = {
    {
      "L3MON4D3/LuaSnip",
      version = "v2.*",
      build = "make install_jsregexp",
    },

    "rafamadriz/friendly-snippets",

    "ribru17/blink-cmp-spell",
  },

  version = "*",

  opts = {
    keymap = {
      preset = "default",
    },

    appearance = {
      nerd_font_variant = "mono",
    },

    completion = {
      menu = { border = "none" },

      documentation = {
        auto_show = true,
        auto_show_delay_ms = 200,
        window = { border = "none" },
      },

      ghost_text = {
        enabled = true,
      },
    },

    snippets = {
      preset = "luasnip",
    },

    sources = {
      default = {
        "lsp",
        "path",
        "snippets",
        "buffer",
      },

      -- Dictionary suggestions only while writing prose, never in code.
      per_filetype = {
        markdown = { inherit_defaults = true, "spell" },
        text = { inherit_defaults = true, "spell" },
        gitcommit = { inherit_defaults = true, "spell" },
      },

      providers = {
        spell = {
          name = "Spell",
          module = "blink-cmp-spell",
          opts = {
            max_entries = 5,
            enable_in_context = function()
              return require("core.spelling").in_spell_context()
            end,
          },
        },
      },
    },

    fuzzy = {
      implementation = "prefer_rust_with_warning",
      sorts = {
        function(a, b)
          local sort = require("blink.cmp.fuzzy.sort")
          if a.source_id == "spell" and b.source_id == "spell" then
            return sort.label(a, b)
          end
        end,
        "score",
        "kind",
        "label",
      },
    },
  },

  config = function(_, opts)
    require("luasnip.loaders.from_vscode").lazy_load()
    require("blink.cmp").setup(opts)
  end,
}
