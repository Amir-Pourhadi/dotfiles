-- ----- Spelling -----

local M = {}

local prose_filetypes = {
  markdown = true,
  text = true,
  gitcommit = true,
}

-- Optimal string alignment distance: Levenshtein plus adjacent transpositions,
-- which are the most common typing mistakes.
local function distance(a, b)
  local la, lb = #a, #b
  local d = {}
  for i = 0, la do
    d[i] = { [0] = i }
  end
  for j = 0, lb do
    d[0][j] = j
  end
  for i = 1, la do
    for j = 1, lb do
      local cost = (a:sub(i, i) == b:sub(j, j)) and 0 or 1
      local value = math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if i > 1 and j > 1 and a:sub(i, i) == b:sub(j - 1, j - 1) and a:sub(i - 1, i - 1) == b:sub(j, j) then
        value = math.min(value, d[i - 2][j - 2] + 1)
      end
      d[i][j] = value
    end
  end
  return d[la][lb]
end

local function is_transposition(a, b)
  if #a ~= #b then
    return false
  end
  local diffs = {}
  for i = 1, #a do
    if a:sub(i, i) ~= b:sub(i, i) then
      diffs[#diffs + 1] = i
    end
  end
  return #diffs == 2
    and diffs[2] == diffs[1] + 1
    and a:sub(diffs[1], diffs[1]) == b:sub(diffs[2], diffs[2])
    and a:sub(diffs[2], diffs[2]) == b:sub(diffs[1], diffs[1])
end

local function match_case(suggestion, word)
  local lower = suggestion:lower()
  if word == word:upper() then
    return lower:upper()
  end
  if word:sub(1, 1) == word:sub(1, 1):upper() then
    return lower:sub(1, 1):upper() .. lower:sub(2)
  end
  return lower
end

--- Return the correction for an obvious typo, or nil when the intended word
--- is not clear enough to guess. Ambiguous words are left for `z=` and the
--- blink spell source instead of being silently rewritten.
function M.correct_word(word)
  if #word < 3 or not word:match("^[A-Za-z']+$") then
    return nil
  end
  if vim.fn.spellbadword(word)[1] == "" then
    return nil
  end

  local lower_word = word:lower()
  local suggestions = {}
  for _, suggestion in ipairs(vim.fn.spellsuggest(lower_word, 5)) do
    if not suggestion:find("%s") then
      suggestions[#suggestions + 1] = suggestion
    end
  end
  if #suggestions == 0 then
    return nil
  end

  local best = suggestions[1]:lower()
  local d1 = distance(lower_word, best)
  local d2 = math.huge
  for i = 2, #suggestions do
    d2 = math.min(d2, distance(lower_word, suggestions[i]:lower()))
  end

  local confident = (d1 == 1 and (is_transposition(lower_word, best) or d2 > d1))
    or (#word >= 8 and d1 == 2 and d2 > d1)
  if not confident then
    return nil
  end

  local corrected = match_case(suggestions[1], word)
  if corrected == word then
    return nil
  end
  return corrected
end

--- Whether the cursor is in prose that should be spellchecked. Buffers
--- without Tree-sitter captures (text, gitcommit) are treated as prose;
--- inside Tree-sitter `@nospell` regions (code blocks, inline code) it is not.
function M.in_spell_context()
  local pos = vim.api.nvim_win_get_cursor(0)
  local ok, captures = pcall(vim.treesitter.get_captures_at_pos, 0, pos[1] - 1, math.max(pos[2] - 1, 0))
  if not ok or #captures == 0 then
    return true
  end
  local in_spell = false
  for _, capture in ipairs(captures) do
    if capture.capture == "nospell" then
      return false
    end
    if capture.capture == "spell" then
      in_spell = true
    end
  end
  return in_spell
end

-- Corrections queued by InsertCharPre. Text cannot be changed from that
-- autocmd, so replacements are applied once the space itself is inserted.
local queues = {}

local function apply_queue(bufnr)
  local queue = queues[bufnr]
  queues[bufnr] = nil
  if not queue or not vim.api.nvim_buf_is_valid(bufnr) then
    return
  end
  local offsets = {}
  for _, item in ipairs(queue.items) do
    local offset = offsets[item.row] or 0
    local start = item.start + offset
    local finish = item.finish + offset
    local line = vim.api.nvim_buf_get_lines(bufnr, item.row, item.row + 1, false)[1] or ""
    if line:sub(start + 1, finish) == item.word then
      vim.api.nvim_buf_set_text(bufnr, item.row, start, item.row, finish, { item.corrected })
      local delta = #item.corrected - #item.word
      offsets[item.row] = offset + delta
      if delta ~= 0 and vim.api.nvim_get_current_buf() == bufnr then
        local cursor = vim.api.nvim_win_get_cursor(0)
        if cursor[1] - 1 == item.row and cursor[2] > finish then
          vim.api.nvim_win_set_cursor(0, { cursor[1], cursor[2] + delta })
        end
      end
    end
  end
end

local function on_insert_char_pre(event)
  if vim.v.char ~= " " or not prose_filetypes[vim.bo[event.buf].filetype] or not vim.wo.spell then
    return
  end
  local cursor = vim.api.nvim_win_get_cursor(0)
  local row, col = cursor[1] - 1, cursor[2]
  local before = vim.api.nvim_get_current_line():sub(1, col)
  local start, finish = before:find("[A-Za-z']+$")
  if not start then
    return
  end
  local word = before:sub(start, finish)
  while word:sub(1, 1) == "'" do
    word = word:sub(2)
    start = start + 1
  end
  while word:sub(-1) == "'" do
    word = word:sub(1, -2)
    finish = finish - 1
  end
  if #word < 3 then
    return
  end
  -- Only correct a standalone word: skip paths, identifiers and filenames.
  local preceding = start > 1 and before:sub(start - 1, start - 1) or ""
  if preceding ~= "" and not preceding:match("[%s%(%)%[%]{}%,%:%;\"'`%-*]") then
    return
  end
  if not M.in_spell_context() then
    return
  end
  local corrected = M.correct_word(word)
  if not corrected then
    return
  end

  local queue = queues[event.buf]
  if not queue then
    queue = { items = {}, scheduled = false }
    queues[event.buf] = queue
  end
  queue.items[#queue.items + 1] = {
    row = row,
    start = start - 1,
    finish = finish,
    word = word,
    corrected = corrected,
  }
  if not queue.scheduled then
    queue.scheduled = true
    local bufnr = event.buf
    vim.schedule(function()
      apply_queue(bufnr)
    end)
  end
end

function M.setup()
  local group = vim.api.nvim_create_augroup("CoreSpelling", { clear = true })
  vim.api.nvim_create_autocmd("FileType", {
    group = group,
    pattern = vim.tbl_keys(prose_filetypes),
    desc = "Enable spelling and space autocorrect for prose buffers",
    callback = function(event)
      vim.bo[event.buf].spelllang = "en"
      -- 'spell' is window-local; a plain buffer assignment fails.
      local winid = vim.fn.bufwinid(event.buf)
      if winid ~= -1 then
        vim.api.nvim_set_option_value("spell", true, { win = winid })
      end
      vim.api.nvim_create_autocmd("InsertCharPre", {
        group = group,
        buffer = event.buf,
        desc = "Queue autocorrect for the word before a typed space",
        callback = on_insert_char_pre,
      })
    end,
  })
end

return M
