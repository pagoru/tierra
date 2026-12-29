# Projects

A project is a git repo in `~/Tierra`. **New project**, or right-click a project and pick **Project settings…**.

| Field | What it does |
| --- | --- |
| Title | The project's name. The repo can have another one |
| Description | Shows on the project's card |
| Repository | Local only (default), one of your GitHub repos, or a new one, private or public |
| Preferred materials | The first one is used for new parts |

## GitHub

Tierra uses your [`gh`](https://cli.github.com) sign-in (`gh auth login`) to list, create and change repos.

- Changes are sent after they are made and when a project is opened. A card says **not sent** while some are waiting.
- Changes made on another computer are fetched when [sync](sync.md) is on. Otherwise Tierra only sends.
- An existing repo can be empty, hold a Tierra project (it is copied here with its history), or hold other files (the project is added next to them).
- A project that already exists can only move to an empty repo, or one that has its history.
- **Local only** stops sending. The repo stays on GitHub.
- A duplicated project is local only.
