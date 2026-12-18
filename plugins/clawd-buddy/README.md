# clawd-buddy

> **Unofficial fan mod.** Clawd is Anthropic's mascot, and his name and sprites
> belong to Anthropic. This mod is not made, endorsed or supported by Anthropic.

An animated Clawd above your Claude Code prompt, with a live dashboard under him:
a context forecast, the prompt cache countdown, your 5-hour, weekly and Fable limits,
and a `/context` style breakdown. Runs in the terminal and the desktop app's Code
tab. Needs Claude Code 2.1.289 or later; the Fable limit also needs a build that
lets mods see the engine's model requests (seen working on 2.1.322), and on one
without that it just does not show.

![Clawd above the prompt, with the sidebar open](https://raw.githubusercontent.com/lperezmo/clawd-buddy-mod/main/docs/demo.gif)

## Install

```
/plugin install clawd-buddy --marketplace lperezmo/clawd-buddy-mod
```

## What you get

- **Clawd:** locks in while Claude works, chills when it goes quiet, celebrates a
  long turn and hops when you talk to him. 8 rides and 36 acts from claude.dev.
- **The line under him:** the model and effort, context fill as weather, the cache countdown, and what
  is left of your 5-hour, weekly and Fable limits. The Fable limit is the figure
  the last reply from a Fable model in the session carried, only on a subscription:
  it holds while you use other models, `↻ refresh` does not read it again, and after
  a plugin reload it waits for the next Fable reply. On a narrow line it is the
  first window to go.
- **Context view:** the window by category, growth per turn and headroom before
  auto-compaction.
- **Sidebar:** `d` moves the lines into a pane beside the conversation.
- **Compaction:** compact or clear with a double press, or auto-compact at a
  threshold you pick.
- **Files:** opens the files Claude touches in your editor, at the changed line.
- **Lines only:** turn off the Show Clawd option and the band keeps the line and
  buttons alone, no Clawd.
- **`/clawd`** commands, and **`/multiply`** on Windows to open more sessions.

## Usage

Clawd shows up above your prompt on his own once the plugin is enabled. Some
things to try:

```
/clawd                 he hops
/clawd celebrate       plays one of his celebrations
/clawd skate           sends him on a ride (walk, skate, car, kite, pool, ...)
/clawd coffee          plays an act by name
/clawd context         model, directory and the dashboard's figures as plain text
/clawd sidebar         moves the lines into a pane beside the conversation
/clawd hide            tucks Clawd away and keeps the lines
/clawd editor zed      opens files in Zed instead of VS Code
/multiply 2            Windows: opens two more Claude sessions in this folder
```

With the band focused (`ctrl+x tab`), single keys work too: `x` opens the context
view, `d` the sidebar, `m` twice compacts, `z` opens the file Claude changed last.

## Privacy

It reads session figures, tool names and file paths, and the rate-limit headers
of Claude's responses for the Fable limit, never your prompts beyond spotting
"thanks" or "yay". It changes nothing in the requests to Claude or their responses,
and sends nothing unless you press `count exactly`.
The full list is in the repository README.

## More

Full docs: [README](https://github.com/lperezmo/clawd-buddy-mod#readme).
License: MIT, see [LICENSE](LICENSE); Clawd's sprites and the token-weather parts
are not covered by it, see [NOTICE](NOTICE).
