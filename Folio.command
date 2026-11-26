#!/bin/sh
app_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
python3 "$app_dir/bootstrap.py" "$@"
result=$?
if [ "$result" -ne 0 ] && [ -t 0 ]; then
    printf 'Press Enter to close. '
    read -r answer
fi
exit "$result"
