# Smoke recording: verify the isolated Pi TUI renders and loads the local package extension.
#
# Requirements:
# - vhs v2.0.1+ with ffmpeg on PATH
# - pi on PATH
# - Cascadia Code font installed (VHS falls back silently if missing)
# - bash
#
# Setup/teardown:
# - Hidden setup deletes and recreates the isolated agent dir under
#   .cache/vhs/pi-tui-smoke/agent and the scratch workspace under
#   /tmp/pi-programmatic-prompt-vhs/pi-tui-smoke/workspace.
# - PI_CODING_AGENT_DIR points Pi at the isolated agent dir, and the local
#   checkout is installed into that dir. The scratch workspace lives outside the
#   repository so Pi does not find the repo's .pi/ and prompt for project trust.
# - --no-skills, --no-prompt-templates, --no-context-files, and --no-approve
#   prevent Pi from loading the host's ~/.agents/skills or project resources.
# - The launch command is hidden so viewers only see the resulting TUI, not
#   isolation flags that are unnecessary for normal use.
# - There is no explicit teardown: VHS closes the PTY while the TUI is still
#   visible, and the next run recreates both directories from scratch.
# - This smoke tape is credential-free, so Pi displays its no-models warning.

Output docs/media/pi-tui-smoke.gif

Require bash
Require pi

Set Shell "bash"
Set FontFamily "Cascadia Code"
Set FontSize 18
Set Columns 90
Set Rows 28
Set Theme "Catppuccin Mocha"
Set Padding 20
Set TypingSpeed 40ms
Set WindowBar Colorful
Set BorderRadius 8
Set MarginFill "#1e1e2e"
Set Margin 20

Hide
Set TypingSpeed 0ms
Type "export PS1='$ '; REPO_ROOT=$PWD; DEMO_DIR=$REPO_ROOT/.cache/vhs/pi-tui-smoke; WORK_DIR=/tmp/pi-programmatic-prompt-vhs/pi-tui-smoke/workspace; rm -rf $DEMO_DIR $WORK_DIR; mkdir -p $DEMO_DIR/agent $WORK_DIR; export PI_CODING_AGENT_DIR=$DEMO_DIR/agent; cd $WORK_DIR; pi install $REPO_ROOT >/dev/null && echo install-''ok" Enter
Wait+Screen /install-ok/
Type "clear" Enter
Type "pi --offline --no-session --no-approve --no-context-files --no-skills --no-prompt-templates" Enter
Wait+Screen /\[Extensions\]/
Sleep 1s
Set TypingSpeed 40ms
Show

Sleep 1s
Screenshot .cache/vhs/pi-tui-smoke/launch.png
Sleep 1s
Type "/programmatic-prompt "
Sleep 1s
Screenshot .cache/vhs/pi-tui-smoke/completions.png
Sleep 3s
