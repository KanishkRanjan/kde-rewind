# KDE Rewind 2026

An unofficial, independent recap of public merge requests across the KDE community. Look up an Invent username or profile URL, explore projects and rankings, play an animated 2D story, and save a poster or video.

## Deploy on Vercel

Import this repository as a **new project** using the **Other** framework preset. Use the repository root. Leave the install and build commands empty and the output directory at its default. The static pages use a Vercel Function at `/api/activity` for public Invent activity. No environment variables are required. The Python script is only for updating the bundled data.

## Preview locally

Run `python3 -m http.server 8751 --bind 127.0.0.1` from this directory. Open [the homepage](http://127.0.0.1:8751/) or [a contributor example](http://127.0.0.1:8751/?user=kanishkranjan#contributor).

The player supports pause, replay, arrow keys and Escape. Reduced motion starts paused. The twelve covers are available in Feed (1080 × 1350) and Story (1080 × 1920) sizes. A shared link preserves the username, format and cover. Videos omit the crew and approvals received. They include approvals given when available.

Video encoding runs locally using WebCodecs on localhost or HTTPS. Choose music and effects or silent output. The browser selects H.264 and AAC in an MP4 when supported, with a WebM fallback. No media upload is required.

## Coverage

The snapshot spans January 1 through December 25, 2026 UTC. It includes 26,870 merged requests in 678 repositories, 1,636 ranked authors and 215 approvers. The sets overlap. Merge rankings and line statistics use that snapshot. Days with a merge counts distinct UTC dates when an MR authored by the contributor landed. For approval-only accounts that number is zero.

Active days on Invent looks up public events on request through the same cutoff. It counts one UTC date for any recorded push, MR or issue action, approval, or comment across Invent, including public forks. The server combines the public merge snapshot with Invent’s profile calendar and daily activity endpoint, which include approvals and discussion notes. When the rolling calendar no longer covers the full period, the REST event feed supplements the available dates. It keeps profile data and event bodies out of the response. A plus sign indicates a lower bound when an upstream lookup is incomplete or the rolling calendar no longer covers the whole window. The Python static server previews the rest of the site. Use Vercel’s runtime to preview the API.

- [KDE Invent](https://invent.kde.org/) provides public merged requests and their approval records via its GraphQL API. Target paths must appear in the [KDE project registry](https://projects.kde.org/api/v1/projects) at refresh time. The registry excludes many personal forks. All branches count, including backports submitted as separate requests. Each request is identified by target path and project-local IID.
- Community totals include automation. The leaderboard and personal statistics exclude GitLab bot accounts, the deleted-user placeholder and known service accounts including scripty. Ranks are shared for ties.
- An approval counts once per approver per merged request. Self-approvals and review comments are excluded. Dates refer to merges. Contributors who only approved requests have a separate story and card based on those requests.
- Line counts use Invent’s reported diff summaries. Biggest MR and cleanup use additions and deletions independently. Direct pushes and activity outside the covered MRs are excluded.
- Lookup runs against snapshot.js locally. The snapshot contains project paths, IIDs, public MR titles, merge dates, usernames, approvers and line counts. It omits emails, profile pictures, descriptions and tokens.

## Refresh the data

With Python 3.9 or later, run the following from the repository root. Choose a completed UTC day in 2026 and an empty cache directory outside the repository. The refresh takes several minutes. Reuse the directory only to resume the same interrupted run.

```sh
python3 -B refresh.py 2026-12-25 --cache ../kde-data-20261225
```

The script rate-limits public API calls, verifies each date range against Invent’s count, checks for duplicate project/IID pairs, and replaces snapshot.js only after validation. Update the snapshot query string in index.html and the figures above when publishing a fresh snapshot. Keep downloaded pages outside the repository.

## Assets

The original retro score and effects are bundled locally. The illustrations combine screen-printed panoramas and animated Canvas 2D drawing. The bundled Anton and Barlow Condensed ExtraBold fonts use the SIL Open Font License. The browser bundle of [Mediabunny 1.66.8](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.8.tgz) is unmodified and distributed under MPL 2.0. License files are included.

The static poster picker includes three Konqi variations, Stargazer, Coder and Explorer. Each has its own link and PNG export. The nine animated scenes keep their original illustrations.

The Konqi illustrations in `konqi.js` adapt [Tyson Tan’s 2013 character design](https://commons.wikimedia.org/wiki/File:Konqui.png) into new blue-and-gold screenprints using image generation. The adaptations are available under the [GNU LGPL version 2.1](Konqi-LGPL-2.1.txt) or later, without warranty.
