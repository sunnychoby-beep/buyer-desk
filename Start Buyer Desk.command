#!/bin/zsh
# Double-click to switch on the engine and open Buyer Desk.
cd "$(dirname "$0")"
(sleep 2; open "https://sunnychoby-beep.github.io/buyer-desk/") &
exec /usr/bin/env python3 engine/engine.py
