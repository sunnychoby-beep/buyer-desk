# Buyer Desk

One place for an exporter's outbound and inbound work.

- **Outbound:** find buyers, emails you tick and send, replies, quotations, samples and orders.
- **Inbound:** company profile, posts, social accounts, product page, enquiries.

Social accounts are not connected yet. Posts are approved here, then copied and published by hand.

Open it: https://sunnychoby-beep.github.io/buyer-desk/

A tutorial starts on the first visit. Press **How to use** at the top to see it again.

## What runs where

- **The page** is hosted on GitHub Pages. Buyers, emails and settings stay in the browser you use. Nothing is stored on GitHub.
- **The engine** (`engine/engine.py`) runs on your own computer and lets the page use Claude to search the web and write emails. It needs Claude Code, signed in. Double-click `Start Buyer Desk.command` and keep its window open.

The engine listens on this computer only, answers only the Buyer Desk page, and gives Claude web search and page reading but no access to files or commands. If you host the page elsewhere, change `ORIGINS` in `engine/engine.py`.

Connecting Gmail, seen tracking and email checking: see [connect/README.md](connect/README.md).

Map search uses data © OpenStreetMap contributors.

All rights reserved.
