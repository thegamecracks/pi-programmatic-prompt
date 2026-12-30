# Full demo: run /programmatic-prompt build in isolated Pi, then test the new spec in a /new session.
#
# Requirements:
# - vhs v2.0.1+ with ffmpeg on PATH
# - pi on PATH
# - Cascadia Code font installed (VHS falls back silently if missing)
# - bash
# - Network access and a logged-in OpenRouter account in the host Pi config, so
#   `pi auth print-bearer-token --provider openrouter` can supply a bearer token.
#   The token is passed only as OPENROUTER_API_KEY to the recording process and
#   is never copied into the isolated agent dir.
# - The model id below must exist in the host or bundled model catalog:
#   openrouter/~deepseek/deepseek-flash-latest
#
# Setup/teardown:
# - Hidden setup deletes and recreates the isolated agent dir under
#   .cache/vhs/programmatic-prompt-build/agent and the scratch workspace under
#   /tmp/pi-programmatic-prompt-vhs/programmatic-prompt-build/workspace.
# - PI_CODING_AGENT_DIR points Pi at the isolated agent dir, and the local
#   checkout is installed into that dir. The scratch workspace lives outside the
#   repository so Pi does not find the repo's .pi/ and prompt for project trust.
# - --no-skills, --no-prompt-templates, --no-context-files, and --no-approve
#   prevent Pi from loading the host's ~/.agents/skills or project resources.
# - Hidden Ctrl+T hides thinking blocks without disabling thinking; --thinking
#   low keeps reasoning off the verbose setting while staying enabled.
# - The launch command and credential setup are hidden so the recording starts
#   directly in the Pi TUI and does not present isolation flags or secrets as
#   required user setup.
# - There is no explicit teardown: VHS closes the PTY while the TUI is still
#   visible, and the next run recreates both directories from scratch.

Output docs/media/programmatic-prompt-build.gif

Require bash
Require pi

Set Shell "bash"
Set FontFamily "Cascadia Code"
Set FontSize 18
Set Columns 90
Set Rows 28
Set Theme "Catppuccin Mocha"
Set Padding 20
Set TypingSpeed 50ms
Set WindowBar Colorful
Set BorderRadius 8
Set MarginFill "#1e1e2e"
Set Margin 20

Hide
Set TypingSpeed 0ms
Type "export PS1='$ '; REPO_ROOT=$PWD; DEMO_DIR=$REPO_ROOT/.cache/vhs/programmatic-prompt-build; WORK_DIR=/tmp/pi-programmatic-prompt-vhs/programmatic-prompt-build/workspace; rm -rf $DEMO_DIR $WORK_DIR; mkdir -p $DEMO_DIR/agent $WORK_DIR; export PI_CODING_AGENT_DIR=$DEMO_DIR/agent; export OPENROUTER_API_KEY=$(PI_CODING_AGENT_DIR=$HOME/.pi/agent pi auth print-bearer-token --provider openrouter); cd $WORK_DIR; pi install $REPO_ROOT >/dev/null && echo setup-''ok" Enter
Wait+Screen /setup-ok/
Type "clear" Enter
Type "pi --offline --model 'openrouter/~deepseek/deepseek-flash-latest' --thinking low --no-session --no-approve --no-context-files --no-skills --no-prompt-templates" Enter
Wait+Screen /\[Extensions\]/
Sleep 1s
Ctrl+T
Sleep 1s
Set TypingSpeed 50ms
Show

Sleep 1s
Type "/programmatic-prompt build omit the <docs> section"
Sleep 1s
Enter
# The preview tool sentinel fires before the agent's final reply finishes streaming.
# Wait until the working indicator is gone from the editor border so /new is typed
# from an idle session, then leave a 1s beat before typing it.
Wait+Screen@240s /Status: authored prompt/
Wait+Screen@60s /(?m)^─+$\n\n^─+$/
Sleep 1s
Screenshot .cache/vhs/programmatic-prompt-build/after-build.png
Sleep 1s
Type "/new"
Sleep 1s
Enter
Wait+Screen@30s /New session started/
Sleep 1s
Type "Do you see a <docs> section in your system prompt?"
Sleep 1s
Enter
Wait+Screen@30s /Working/
Wait+Screen@120s /(?m)^─+$\n\n^─+$/
Screenshot .cache/vhs/programmatic-prompt-build/answer.png
Sleep 3s
