#!/usr/bin/env bash
## Toolchain Trail demo mode: make this computer look like a brand-new
## student's for chosen stations, so they fail and you can show the setup live.
## Nothing is uninstalled. Every change is saved in ~/.toolchain-demo and undone
## by "restore".
##
## Run inside WSL Ubuntu or Linux (bash 4+), from a pages checkout:
##   bash scripts/toolchain_demo.sh hide                 # asks which stations to hide
##   bash scripts/toolchain_demo.sh hide git-village-hall editor-isle-tower
##   bash scripts/toolchain_demo.sh hide all
##   bash scripts/toolchain_demo.sh hide all --dry-run   # only lists, changes nothing
##   bash scripts/toolchain_demo.sh status               # what is hidden now
##   bash scripts/toolchain_demo.sh restore editor-isle-tower
##   bash scripts/toolchain_demo.sh restore              # puts everything back
##
## How each kind of item is hidden (the list is in toolchain_demo_items.txt):
##   folder   moved into ~/.toolchain-demo/folders (opencs/pages is kept there as
##            opencs_pages, so it fails the check too), moved back on restore. If you
##            cloned a new one during the demo, it is kept as <name>-demo-<time>.
##   command  a stub in ~/.toolchain-demo/bin says "<name>: command not found". A
##            marked block in your shell startup file puts that folder first on PATH.
##   git      the global value is saved, then unset, and set back on restore.
##   module   a Python module (pip) is shadowed by one that says "No module named
##            pip", in ~/.toolchain-demo/python, which the same block puts first
##            on PYTHONPATH. The agent's "python -m pip" check then fails too.
## A station also comes back by itself when you do what its briefing says, the
## way it would for a student (the "setup" lines in the items file): running
## ./scripts/activate_ubuntu.sh brings back ruby, gem and bundle, and typing
## "code ." or "code --version" brings back the editor (the agent's own
## checks never bring anything back). The clone and the git name and
## email come back for real when you clone and run git config.
## Open a new terminal after hide or restore so it picks up the PATH change.
## Hide also keeps a copy of this script in ~/.toolchain-demo, so
##   bash ~/.toolchain-demo/toolchain_demo.sh restore
## works even while the pages folder you ran it from is moved aside.

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ITEMS_FILE="${TOOLCHAIN_DEMO_ITEMS:-$SCRIPT_DIR/toolchain_demo_items.txt}"
STATE_DIR="$HOME/.toolchain-demo"
STUB_DIR="$STATE_DIR/bin"
FOLDER_STORE="$STATE_DIR/folders"
GIT_STORE="$STATE_DIR/git"
MODULE_DIR="$STATE_DIR/python"
HIDDEN_LIST="$STATE_DIR/hidden-stations"
RESTORE_COMMAND="$STATE_DIR/toolchain_demo.sh"
# The Toolchain Trail agent's program name; commands it runs are checks, never setup.
AGENT_PROGRAM="toolchain_agent.py"
BLOCK_START="# >>> toolchain-demo: hides tools for a Toolchain Trail demo (undo: bash ~/.toolchain-demo/toolchain_demo.sh restore) >>>"
BLOCK_END="# <<< toolchain-demo <<<"

DRY_RUN=false

usage() {
    sed -n 's/^## \{0,1\}//p' "$0"
}

# The startup file the agent's fresh-PATH check reads ($SHELL -ic).
shell_startup_file() {
    if [ "$(basename "${SHELL:-bash}")" = "zsh" ]; then
        echo "$HOME/.zshrc"
    else
        echo "$HOME/.bashrc"
    fi
}

# Every station named in the items file, in file order, once each.
known_stations() {
    awk '!/^#/ && NF >= 3 && !seen[$1]++ { print $1 }' "$ITEMS_FILE"
}

# "<kind> <value>" lines for one station.
items_for() {
    awk -v station="$1" '!/^#/ && NF >= 3 && $1 == station { print $2, $3 }' "$ITEMS_FILE"
}

is_known_station() {
    known_stations | grep -qx -- "$1"
}

is_hidden() {
    [ -f "$HIDDEN_LIST" ] && grep -qx -- "$1" "$HIDDEN_LIST"
}

hidden_stations() {
    if [ -f "$HIDDEN_LIST" ]; then cat "$HIDDEN_LIST"; fi
}

# True when another hidden station (not $2) also hides this command.
command_needed_elsewhere() {
    local command_name="$1" leaving_station="$2" station
    for station in $(hidden_stations); do
        [ "$station" = "$leaving_station" ] && continue
        if items_for "$station" | grep -qx -- "command $command_name"; then
            return 0
        fi
    done
    return 1
}

say() {
    if [ "$DRY_RUN" = true ]; then echo "  would $1"; else echo "  $1"; fi
}

# A copy of this script and its list in ~/.toolchain-demo, so restore still
# works when the checkout it ran from is the folder that was moved aside.
keep_restore_copy() {
    mkdir -p "$STATE_DIR"
    if [ "$SCRIPT_DIR" != "$STATE_DIR" ]; then
        cp -- "${BASH_SOURCE[0]}" "$RESTORE_COMMAND"
        cp -- "$ITEMS_FILE" "$STATE_DIR/toolchain_demo_items.txt"
    fi
}

# ---------- shell startup block ----------

add_path_block() {
    local startup_file
    startup_file="$(shell_startup_file)"
    if [ -f "$startup_file" ] && grep -qxF -- "$BLOCK_START" "$startup_file"; then
        # Written by an older version: replace it so it has every line below.
        [ "$DRY_RUN" = true ] || remove_path_block >/dev/null
    else
        say "add a PATH block to the end of $startup_file"
    fi
    [ "$DRY_RUN" = true ] && return 0
    if [ -f "$startup_file" ] && [ ! -f "$STATE_DIR/$(basename "$startup_file").before-demo" ]; then
        cp "$startup_file" "$STATE_DIR/$(basename "$startup_file").before-demo"
    fi
    # At the end, so it wins over PATH lines earlier in the file (e.g. /opt/gems/bin).
    printf '%s\n%s\n%s\n%s\n' "$BLOCK_START" \
        'export PATH="$HOME/.toolchain-demo/bin:$PATH"' \
        'export PYTHONPATH="$HOME/.toolchain-demo/python${PYTHONPATH:+:$PYTHONPATH}"' \
        "$BLOCK_END" >> "$startup_file"
}

remove_path_block() {
    local startup_file filtered
    startup_file="$(shell_startup_file)"
    [ -f "$startup_file" ] || return 0
    grep -qxF -- "$BLOCK_START" "$startup_file" || return 0
    say "remove the PATH block from $startup_file"
    [ "$DRY_RUN" = true ] && return 0
    filtered="$(mktemp)"
    awk -v start="$BLOCK_START" -v end="$BLOCK_END" '
        $0 == start { inside = 1; next }
        inside && $0 == end { inside = 0; next }
        !inside
    ' "$startup_file" > "$filtered"
    cat "$filtered" > "$startup_file"   # keeps the file's owner and permissions
    rm -f "$filtered"
}

# ---------- hide one item ----------

# Where a hidden folder is kept: opencs/pages becomes folders/opencs_pages, so
# running the agent from the hidden copy still fails Terminal Town Gate.
stored_folder() {
    echo "$FOLDER_STORE/${1//\//_}"
}

hide_folder() {
    local relative="$1" source="$HOME/$1" stored
    stored="$(stored_folder "$1")"
    if [ ! -d "$source" ]; then
        echo "  ~/$relative is not there; nothing to move (it already fails like a new student's)"
        return 0
    fi
    case "$PWD/" in
        "$source"/*)
            echo "You are inside ~/$relative, which would be moved. Run this from another folder (cd ~ first)." >&2
            exit 2
            ;;
    esac
    say "move ~/$relative to $stored"
    [ "$DRY_RUN" = true ] && return 0
    mkdir -p "$FOLDER_STORE"
    mv -- "$source" "$stored"
}

# A stub that looks like a missing command. Before failing, it asks "lift"
# whether the way it was run is the station's setup step; if so, the station
# comes back and the real command runs instead.
write_hiding_stub() {
    local name="$1"
    cat > "$STUB_DIR/$name" <<EOF
#!/bin/sh
# Hidden by the Toolchain Trail demo mode. Undo: bash ~/.toolchain-demo/toolchain_demo.sh restore
parent="\$(tr '\\000' ' ' < /proc/\$PPID/cmdline 2>/dev/null)"
if bash "$RESTORE_COMMAND" lift "$name" "\$parent" "\$@" >/dev/null 2>&1; then
    exec "$STUB_DIR/$name" "\$@"
fi
echo "$name: command not found" >&2
exit 127
EOF
    chmod +x "$STUB_DIR/$name"
}

# Once a station comes back, its stub runs the real command. It stays a file
# (restore deletes it) because an open terminal may have remembered this path.
write_passthrough_stub() {
    local name="$1"
    cat > "$STUB_DIR/$name" <<EOF
#!/bin/sh
# Brought back during the Toolchain Trail demo; restore deletes this file.
PATH="\$(printf '%s' ":\$PATH:" | sed 's#:$STUB_DIR:#:#g; s#^:##; s#:\$##')"
exec $name "\$@"
EOF
    chmod +x "$STUB_DIR/$name"
}

is_hiding_stub() {
    [ -f "$STUB_DIR/$1" ] && grep -q 'command not found' "$STUB_DIR/$1"
}

hide_command() {
    local name="$1"
    if is_hiding_stub "$name"; then
        echo "  '$name' is already hidden"
        return 0
    fi
    say "hide the '$name' command (stub in $STUB_DIR)"
    [ "$DRY_RUN" = true ] && return 0
    mkdir -p "$STUB_DIR"
    write_hiding_stub "$name"
}

# A package with the module's name that looks like the module is not
# installed: "python3 -m pip" prints "No module named pip" and "import pip" fails.
hide_module() {
    local name="$1" package="$MODULE_DIR/$1"
    if [ -d "$package" ]; then
        echo "  the Python module '$name' is already hidden"
        return 0
    fi
    say "hide the Python module '$name' (in $MODULE_DIR)"
    [ "$DRY_RUN" = true ] && return 0
    mkdir -p "$package"
    cat > "$package/__init__.py" <<EOF
# Hidden by the Toolchain Trail demo mode. Undo: bash ~/.toolchain-demo/toolchain_demo.sh restore
import sys
if sys.argv[:1] != ["-m"]:  # "python -m $name" goes on to __main__.py
    raise ModuleNotFoundError("No module named '$name'", name="$name")
EOF
    cat > "$package/__main__.py" <<EOF
import sys
sys.stderr.write(f"{sys.executable}: No module named $name\\n")
sys.exit(1)
EOF
}

hide_git_setting() {
    local key="$1" value
    if ! value="$(git config --global --get "$key")"; then
        echo "  git $key is not set; nothing to save"
        return 0
    fi
    say "save and unset git --global $key"
    [ "$DRY_RUN" = true ] && return 0
    mkdir -p "$GIT_STORE"
    printf '%s' "$value" > "$GIT_STORE/$key"
    git config --global --unset-all "$key"
}

# ---------- restore one item ----------

restore_folder() {
    local relative="$1" target="$HOME/$1" stored aside
    stored="$(stored_folder "$1")"
    [ -d "$stored" ] || return 0
    if [ -e "$target" ]; then
        # The demo made a new clone here; keep it instead of deleting it.
        aside="$target-demo-$(date +%Y%m%d%H%M%S)"
        say "keep the clone made during the demo as $aside"
        [ "$DRY_RUN" = true ] || mv -- "$target" "$aside"
    fi
    say "move your original ~/$relative back"
    [ "$DRY_RUN" = true ] && return 0
    mkdir -p "$(dirname "$target")"
    mv -- "$stored" "$target"
}

restore_command() {
    local name="$1" station="$2"
    is_hiding_stub "$name" || return 0
    if command_needed_elsewhere "$name" "$station"; then
        echo "  '$name' stays hidden: another hidden station also uses it"
        return 0
    fi
    say "unhide the '$name' command"
    [ "$DRY_RUN" = true ] || write_passthrough_stub "$name"
}

# Python imports afresh in every process, so deleting the package is enough,
# even for an agent that started while it was hidden.
restore_module() {
    local name="$1"
    [ -d "$MODULE_DIR/$name" ] || return 0
    say "unhide the Python module '$name'"
    [ "$DRY_RUN" = true ] || rm -rf -- "${MODULE_DIR:?}/${name:?}"
}

restore_git_setting() {
    local key="$1" saved="$GIT_STORE/$1"
    [ -f "$saved" ] || return 0
    say "set git --global $key back to its saved value"
    [ "$DRY_RUN" = true ] && return 0
    git config --global --replace-all "$key" "$(cat "$saved")"
    rm -f -- "$saved"
}

# ---------- stations ----------

hide_station() {
    local station="$1" kind value
    if is_hidden "$station"; then
        echo "$station is already hidden."
        return 0
    fi
    echo "Hiding $station:"
    while read -r kind value; do
        case "$kind" in
            folder) hide_folder "$value" ;;
            command) hide_command "$value" ;;
            module) hide_module "$value" ;;
            git) hide_git_setting "$value" ;;
            setup) ;;  # only read by "lift"
            *) echo "Unknown kind '$kind' in $ITEMS_FILE" >&2; exit 2 ;;
        esac
    done < <(items_for "$station")
    [ "$DRY_RUN" = true ] || echo "$station" >> "$HIDDEN_LIST"
}

restore_station() {
    local station="$1" kind value remaining
    if ! is_hidden "$station"; then
        echo "$station is not hidden."
        return 0
    fi
    echo "Restoring $station:"
    while read -r kind value; do
        case "$kind" in
            folder) restore_folder "$value" ;;
            module) restore_module "$value" ;;
            command) restore_command "$value" "$station" ;;
            git) restore_git_setting "$value" ;;
        esac
    done < <(items_for "$station")
    [ "$DRY_RUN" = true ] && return 0
    remaining="$(grep -vx -- "$station" "$HIDDEN_LIST" || true)"
    printf '%s' "${remaining:+$remaining$'\n'}" > "$HIDDEN_LIST"
}

# Turns "all", names or nothing (ask) into a list of station ids.
choose_stations() {
    local action="$1"; shift
    local station choice
    if [ "$#" -eq 1 ] && [ "$1" = "all" ]; then
        known_stations
        return 0
    fi
    if [ "$#" -gt 0 ]; then
        for station in "$@"; do
            if ! is_known_station "$station"; then
                echo "Unknown station '$station'. Stations: $(known_stations | tr '\n' ' ')" >&2
                exit 2
            fi
            echo "$station"
        done
        return 0
    fi
    mapfile -t options < <(known_stations)
    echo "Which stations should $action? Type numbers separated by spaces, or 'all'." >&2
    for index in "${!options[@]}"; do
        echo "  $((index + 1)). ${options[$index]}" >&2
    done
    read -r -p "> " choice
    if [ "$choice" = "all" ]; then
        printf '%s\n' "${options[@]}"
        return 0
    fi
    for number in $choice; do
        if [[ "$number" =~ ^[0-9]+$ ]] && [ "$number" -ge 1 ] && [ "$number" -le "${#options[@]}" ]; then
            echo "${options[$((number - 1))]}"
        else
            echo "Not a station number: $number" >&2
            exit 2
        fi
    done
}

show_status() {
    local station
    echo "Hidden for the demo:"
    if [ -s "$HIDDEN_LIST" ]; then
        for station in $(hidden_stations); do echo "  $station"; done
    else
        echo "  nothing"
    fi
}

hide() {
    local stations
    stations="$(choose_stations "fail" "$@")"
    [ -n "$stations" ] || { echo "No stations chosen; nothing changed."; return 0; }
    if [ "$DRY_RUN" != true ]; then
        keep_restore_copy
    fi
    for station in $stations; do hide_station "$station"; done
    add_path_block
    if [ "$DRY_RUN" = true ]; then
        echo "Dry run: nothing was changed."
    else
        echo "Done. Open a new terminal so it picks up the change."
        echo "Undo with: bash $RESTORE_COMMAND restore"
        echo "(that copy works even while your pages folder is moved aside)"
    fi
}

restore() {
    local stations
    if [ "$#" -eq 0 ]; then
        stations="$(hidden_stations)"
    else
        stations="$(choose_stations "restore" "$@")"
    fi
    for station in $stations; do restore_station "$station"; done
    if [ "$DRY_RUN" = true ]; then
        echo "Dry run: nothing was changed."
        return 0
    fi
    # Once nothing is hidden, take the PATH block and the stubs away.
    if [ ! -s "$HIDDEN_LIST" ]; then
        remove_path_block
        rm -rf -- "${STUB_DIR:?}" "${MODULE_DIR:?}"
    fi
    echo "Done. Open a new terminal so it picks up the change."
}

# The program that ran a hidden command, from its parent's command line: the
# script's name for "bash ./scripts/activate_ubuntu.sh" or
# "python3 toolchain_agent.py ...", or the shell's own name ("-bash") when a
# person typed the command. Options before the script (bash -x) are skipped.
parent_program() {
    local interpreter word
    read -r interpreter _ <<< "$1"
    for word in ${1#"$interpreter"}; do
        case "$word" in -*) ;; *) basename -- "$word"; return 0 ;; esac
    done
    basename -- "$interpreter"
}

# True when a hidden command run by <parent program> is the setup step
# <program>: that setup script ran it, or <program> is the command itself and
# a person ran it (the fix step "code --version"). The agent's own checks never
# count, or a station would pass before the person fixed anything.
is_setup_step() {
    local program="$1" command_name="$2" runner="$3"
    [ "$runner" = "$program" ] && return 0
    [ "$program" = "$command_name" ] && [ "$runner" != "$AGENT_PROGRAM" ]
}

# Run by a hiding stub: lift <command> <parent command line> [arguments...].
# Brings back every hidden station whose setup step this run is, even ones
# that hide other commands, so activate_ubuntu.sh brings back bundle for Build
# Bridge too. Succeeds if <command> itself is back; it stays hidden while a
# station that is still hidden needs it (bundle waits for Ruby).
lift() {
    local command_name="$1" runner station kind value
    runner="$(parent_program "$2")"
    for station in $(hidden_stations); do
        while read -r kind value; do
            if [ "$kind" = "setup" ] && is_setup_step "$value" "$command_name" "$runner"; then
                restore_station "$station" >/dev/null
                break
            fi
        done < <(items_for "$station")
    done
    ! is_hiding_stub "$command_name"
}

main() {
    local action="${1:-}"
    [ "$#" -gt 0 ] && shift
    local arguments=()
    for argument in "$@"; do
        case "$argument" in
            --dry-run) DRY_RUN=true ;;
            *) arguments+=("$argument") ;;
        esac
    done
    case "$action" in
        hide) hide "${arguments[@]+"${arguments[@]}"}" ;;
        restore) restore "${arguments[@]+"${arguments[@]}"}" ;;
        status) show_status ;;
        lift) lift "${arguments[@]+"${arguments[@]}"}" ;;
        -h|--help|help) usage ;;
        *) usage >&2; exit 2 ;;
    esac
}

main "$@"
