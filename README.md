# Buyer Desk

Find overseas buyers, write a personal email to each one, and follow every reply to an order.

Open it: https://sunnychoby-beep.github.io/buyer-desk/

## What runs where

- **The page** is hosted on GitHub Pages. Buyers, emails and settings stay in the browser you use. Nothing is stored on GitHub.
- **The engine** (`engine/engine.py`) runs on your own computer and lets the page use Claude to search the web and write emails. It needs Claude Code, signed in. Double-click `Start Buyer Desk.command` and keep its window open.

The engine listens on this computer only, answers only the Buyer Desk page, and gives Claude web search and page reading but no access to files or commands. If you host the page elsewhere, change `ORIGINS` in `engine/engine.py`.

Connecting Gmail, seen tracking and email checking: see [connect/README.md](connect/README.md).

Map search uses data © OpenStreetMap contributors.

All rights reserved.
