# Feedback Schedule — Administrative User Guide

- **Site:** [feedbackschedule.com](https://feedbackschedule.com)
- **Audience:** Barbershop administrative judges building evaluation / feedback schedules
- **Open source:** [github.com/mblac056/feedbackschedule](https://github.com/mblac056/feedbackschedule)

This guide walks through the full product: from an empty browser tab to printed reports and phone-friendly published schedules for judges and entrants. It is written for BHS-style contest feedback options (1xLong / 3x20 / 3x10 feedback), but the same workflow applies anywhere you need preference-aware eval grids.

---

## Table of contents

1. [Introduction](#1-introduction)
2. [Install the app (PWA)](#2-install-the-app-pwa)
3. [Home page and navigation](#3-home-page-and-navigation)
4. [Create page overview](#4-create-page-overview)
5. [Settings](#5-settings)
6. [Importing contest data](#6-importing-contest-data)
7. [Managing judges](#7-managing-judges)
8. [Managing entrants](#8-managing-entrants)
9. [What the tool assumes, and what it doesn’t](#9-what-the-tool-assumes-and-what-it-doesnt)
10. [Populate Grid](#10-populate-grid)
11. [Evaluation Preferences panel](#11-evaluation-preferences-panel)
12. [Working the grid](#12-working-the-grid)
13. [Alerts and critical conflicts](#13-alerts-and-critical-conflicts)
14. [Export and backup](#14-export-and-backup)
15. [Printable reports](#15-printable-reports)
16. [Assigning rooms when judges visit groups](#16-assigning-rooms-when-judges-visit-groups)
17. [Preview and publish](#17-preview-and-publish)
18. [Published hub and person pages](#18-published-hub-and-person-pages)
19. [Live session timer and sounds](#19-live-session-timer-and-sounds)
20. [Keyboard shortcuts and tips](#20-keyboard-shortcuts-and-tips)
21. [Data stored in this browser](#21-data-stored-in-this-browser)
22. [End-to-end checklist](#22-end-to-end-checklist)
23. [Questions and expertise](#23-questions-and-expertise)

---

## 1. Introduction

Feedback Schedule helps you build visual feedback session grids for a contest weekend: judges, entrants, preferences, drag-and-drop placement, conflict checks, printable packets, and shareable links.

### No account required

- **No login**
- **No password**
- Anyone can open the site and start building

Work in progress lives in **this browser’s local storage**. It does not sync to the cloud until you **Publish**. Another computer, phone, or browser profile will not see your unpublished schedule unless you **export a JSON file** and import it there.

### Devices

The site is **responsive**. You can drive it on a phone in a pinch, but the scheduling grid is designed for a **laptop or desktop with a mouse** (drag, marquee select, preferences panel). Use a larger screen when you are building; use phones for *viewing* published schedules.

### Design philosophy

The tool will schedule **what you ask it to schedule**. It will not invent contest parameters for you (finals cutoffs, chorus-only blocks, district protocols). It will show **trade-offs** (preference hits and misses, avoid-list conflicts, yellow alerts, red physics problems) so you can justify creative decisions with evidence. You’re still the expert for everything that doesn’t fit in a spreadsheet.

---

## 2. Install the app (PWA)

Feedback Schedule is a **Progressive Web App**. Installing it is optional but recommended for administrators.

### Why install

| Benefit | Detail |
|---------|--------|
| Dedicated icon | Launch like a normal app from the dock / home screen |
| Offline editor | App shell and assets are cached so you can keep working on a saved local schedule without connectivity |
| Auto-update | When you open the app **online**, it will load the latest version if one has shipped |

### How to install

- **Chrome / Edge (desktop):** address-bar install icon, or browser menu → **Install Feedback Schedule**
- **Safari (iPhone / iPad):** Share → **Add to Home Screen**
- **Android Chrome:** menu → **Install app** / **Add to Home Screen**

### Update prompts (create page)

While using Create, you may see:

- **App ready to work offline** — cache is prepared  
- **New version available!** → **Update** or **Later**

### Offline limits

- Local create/edit can work from cache + localStorage  
- **Published** codes (shared hub / person pages) require the network; they are not cached for offline viewing  

---

## 3. Home page and navigation

The home page is for **viewers** (and for admins jumping into create).

| Control | Behavior |
|---------|----------|
| **Schedule code** field | Placeholder `ABC-DEF`; formats as two groups of three; uppercases letters |
| **View schedule** | Opens the published hub for that six-character code |
| **Create a schedule** | Opens the admin editor (`/create`) |
| Footer **Open Source** | Links to the GitHub repository |

Invalid codes show: **Enter a six-character code (ABC-DEF).**

---

## 4. Create page overview

The create page is the admin workspace. Until at least one judge exists, you see the empty-state import for the Assignments Report. After that, the main layout appears.

### Header controls

| Control | What it does |
|---------|----------------|
| **Feedback Schedule** (brand) | Returns to the home / code-entry page |
| **Manage Entrants** | Roster, preferences, Include checkboxes |
| **Manage Judges** | Categories, rooms, active/inactive |
| **Import/Export** | Full JSON backup and restore (shortcut **E**) |
| **Settings** | Round name, movement, times, lengths, publish prefix, publishing (reserve a code, edit token, use an existing code) |
| Theme toggle | Light / dark mode (create page; preference is remembered) |
| **Refresh** | Reloads the page |

On narrow screens the same actions live in the hamburger menu.

### Main toolbar (once judges exist)

| Control | What it does |
|---------|----------------|
| **Populate Grid** | Auto-places unscheduled sessions (only when nothing is scheduled yet) |
| **Clear Grid** | Unschedules everything after confirm; session *blocks* remain in Unassigned |
| **Preflight** | Opens a checklist to double-check the round before printing (see [Preflight checklist](#preflight-checklist)) |
| **Print** | Prints the Feedback Matrix; disabled if any **red** conflict exists |
| Print dropdown | Other reports (see [Printable reports](#15-printable-reports)) |
| **Publish** | Shareable code / preview (see [Preview and publish](#17-preview-and-publish)); disabled on red conflicts. Below it, a status line shows the code and whether attendees see the latest version |
| **Session Format** | Shows current movement mode (color-coded) — **Groups moving to Judges** or **Judges moving to Groups** |
| **Total Length** | Span from earliest to latest session; turns **red if over 120 minutes** |

Below the toolbar: conflict banners (if any), the time × judge **grid**, and **Unassigned Sessions**.

---

## 5. Settings

Open **Settings** from the header.

| Setting | Purpose |
|---------|---------|
| **Feedback Round** | Human label for this schedule (example placeholder: `2027 Spring ONT Quartet Finals`). Used in export filenames, print titles, and the published hub heading |
| **Publish code prefix** | Optional ≤3 alphanumeric characters stuck on the front of new publish codes. Remaining characters are random (avoiding 0/O/1/I/L) |
| **Movement** | **Judges visit groups** or **Groups visit judges**. Controls which side “owns” rooms on the matrix and printouts. When judges visit groups, see [Assigning rooms when judges visit groups](#16-assigning-rooms-when-judges-visit-groups) |
| **Feedback Start Time** | Clock time for the top of the grid (also editable by clicking the first time-slot label on the far left of the grid) |
| **1XLong Length (minutes)** | Default **40** |
| **3X20 Length (minutes)** | Default **20** |
| **3X10 Length (minutes)** | Default **10** |

### Validation and resets

- Lengths must be **multiples of 5**, and **3X10 &lt; 3X20 &lt; 1XLong**  
- Changing lengths shows **Warning: Scheduling Grid Reset** — the grid will be cleared (export first if you care about placements)  
- **Reset to Defaults** — settings only  
- **Complete Reset** — deletes judges, entrants, session blocks, settings, preference notes, and local publish credentials in this browser, then reloads. It does **not** clear your theme preference. Export first if you want to restore the same publish code later. The warning names the code this browser will lose.  

When you save entrants after a roster that is mostly choruses or mostly quartets, you may also be prompted to **Switch Movement** (or keep the current mode). That prompt is advisory convenience, not a hard rule.

---

## 6. Importing contest data

You can enter or edit everything by hand. For a real contest, CSV import is faster.

### Assignments Report → Judges

Shown on the empty create page as **Import Judges from CSV**.

- Drag and drop or browse  
- Expects an **Assignments Report** CSV  
- Imports **Official** judges in categories **MUS / PER / SNG**  
- Required columns include **Name**, **Type**, **Category**  
- Success may report how many rows were imported vs filtered out  

### DRCJ Report → Entrants

**Manage Entrants** → **Import Entrants** → **Import Entrants from CSV**.

- Expects **DRCJ Report** format (Group Name, OA, Shared Members, and related columns)  
- Chorus vs quartet comes from the file name (contains “chorus” → Chorus). Choruses sing one round, so a chorus **OA** imports as **O/A Final**; a quartet **OA** imports as **O/A Semi-Final**  
- Missing **Group Name** fails loudly  

### Eval Preferences → Preferences

**Manage Entrants** → **Import Preferences**.

- Disabled until at least one judge exists (**No judges in the system yet**)  
- Expects the preferences submission CSV (group name, groups to avoid, eval type, 1st/2nd/3rd choice, etc.)  
- If a group has both **Eval Type Semifinals** and **Eval Type Finals**, and the two values differ, the import uses the semifinals preference. Check **Use finals preferences** to use the finals value instead. A group that only has one of those columns is unchanged either way. Mismatched rows are still listed as warnings, including which value was applied.  
- Results dialog summarizes **Entrants Updated**, **Not Found**, **Rows Skipped**, warnings, and what changed  

**Tip:** Import judges first, then entrants (both quartets and choruses), then preferences, so judge-name matching works.

---

## 7. Managing judges

**Manage Judges** — add, edit, remove.

| Field | Notes |
|-------|-------|
| **Name** | Display name on grid and reports |
| **Category** | SNG / MUS / PER |
| **Room** | Used when groups move to judges |
| **Active** | Inactive judges are hidden from the grid; closing the modal **unschedules** their sessions |

Empty state copy points you back to CSV import on the main page if you have no judges yet.

Unsaved changes warn before close: **Are you sure you want to close without saving?**

On the grid, judge headers show:

- Name and category  
- Room (when relevant for movement mode)  
- Assigned duration, or **No sessions**  
- Preference badges (**1** / **2** / **3**) when an entrant is selected  

You can **drag judge headers** to reorder columns while editing. That order is for experimentation; **Populate Grid** rebuilds pods and will rearrange judges again.

---

## 8. Managing entrants

**Manage Entrants** is the roster and preference worksheet.

### Toolbar and filters

- **Add Entrant**, **Import Entrants**, **Import Preferences**, **Save & Close**, **Close**  
- **Entrants to Display:** **All** / **Choruses** / **Quartets**  
- Count of selected vs total when filtering  

### Columns

| Field | Purpose |
|-------|---------|
| **Include** | Whether this group gets session blocks for *this* feedback round. Header checkbox can select all eligible rows in the current filter. Disabled when Preference is **None** |
| **Name** | Group name |
| **Group Type** | Chorus or Quartet |
| **Score** | Contest score. Sorting by Score **rewrites persisted priority order** |
| **Groups to Avoid** | Bidirectional avoid list (shared members, etc.). Type a name and press Enter or pick a suggestion; remove with × |
| **Preference** | Preferred session type: **1xLong**, **3x20**, **3x10**, or **None** (None clears Include) |
| **Judge 1 / 2 / 3** | First through third choice judges |
| **Eval Only** | Displayed from import when present (TRUE/FALSE); not a free-edit workflow field |
| **Room** | Used when judges visit groups — see [Assigning rooms when judges visit groups](#16-assigning-rooms-when-judges-visit-groups) |
| **Performers** | Headcount — helps you reason about room capacity |
| **O/A Semi-Final / O/A Final** | Order of appearance for judge schedules and related printouts |
| Delete | Remove the entrant |

### Priority order

Populate and preference-aware placement respect entrant **order**.

- **Drag rows** in Manage Entrants (and in the Preferences panel) to set priority  
- **Sort by Score** also **reprioritizes** and saves that order  
- Sorting other columns is for browsing and does **not** change priority  

### Saving Include

- Checking **Include** generates that group’s session blocks (from Preference) into **Unassigned Sessions**  
- Unchecking removes those blocks  

If no one is Included yet, Unassigned shows **No entrants included in schedule yet.**

---

## 9. What the tool assumes, and what it doesn’t

### No implicit contest “sessions”

The software does **not** know:

- That all choruses sing in one contest session  
- That only the top N quartets advance to finals  
- Your district’s local feedback protocols  

**You** choose who is **Include**d and which session types they get. Then the tool places them.

### Guardrails, not a straitjacket

It will not force a particular philosophy, and it will not stop creative layouts unless they break physical possibility (true double-booking). Yellow alerts are “you should look at this.” Red conflicts are “you cannot print or publish until this is fixed.” Preference reds are “here’s the cost of this choice”—not a fail grade.

---

## 10. Populate Grid

Once judges exist and the right people are **Include**d:

1. Put entrants in the priority order you care about  
2. Click **Populate Grid**

### What it does

- Clears scheduled placements and runs a **pod-based** algorithm (same family of idea as BuildEvalMatrix)  
- Groups 3x10 / 3x20 into pods that rotate through sets of three judges  
- Places **1xLong** onto judges with remaining capacity  
- Tries **1st → 2nd → 3rd** judge preference, with conflict-aware fallbacks  
- May leave algorithmic **bye** gaps for judges (those appear as BYE rows on prints and public schedules, not as blocks on the create grid)  
- **Does not change** session types — only *where* existing blocks are placed  

### When the button appears

- **Populate Grid** — only if nothing is currently scheduled  
- If the grid already has placements, use **Clear Grid** (confirm dialog), then Populate again  

### Clear Grid

Confirmation: **Are you sure you want to clear the grid? This action cannot be undone.**  
Sessions return to **Unassigned**; types and entrant data remain.

### Build from scratch instead

Populate always uses the pod approach. If the venue allows a non-pod layout, clear the grid and drag from **Unassigned Sessions** yourself. You still get conflict banners, preference feedback, print, and publish.

---

## 11. Evaluation Preferences panel

Open with the side tab or by pressing **P**.

### Summary pills (also on the closed tab)

| Pill | Meaning |
|------|---------|
| **Good/Assigned** (green) | No group-to-avoid conflict / preferred type / preferred assignment (no differentiation for 1st, 2nd, and 3rd choice judge, so the goal is not necessarily to maximize this number as much as it is to find the best balance) |
| **Conflicts** (red) | Group-to-avoid issue or non-preferred type |
| **Unassigned/Mismatched** (gray) | Neutral |

These counts give a **broad overview** without opening the full panel.

### Table columns

**#**, **Name**, **Groups to Avoid**, **Preference**, **Judge 1/2/3**, **Byes**

Color cues (approximate):

- Avoid pills: green OK, red dashed = time conflict with that group  
- Preference: green = scheduled type matches preference; red = mismatch  
- Judges: green = that preferred judge is assigned; gray = not; category color dots  
- **Byes**: minutes of gap between first and last session for that entrant (`-` if none)  

### Cross-highlighting with the grid

- Select a group in the panel to find them on the grid  
- Select a group on the grid (session **dot** or click) to see priority / preference context  
- Judge headers show **1 / 2 / 3** badges for the selected entrant’s preferred judges  
- Groups to Avoid for that group are also highlighted on the grid in light blue  

### Drag to reorder

Dragging rows in this panel reorders entrants (and related session block order) in local storage. Useful after you decide “this group needs to get more of their preferences”—reorder, **Clear Grid**, **Populate Grid** again. The algorithm takes order into account.

### Notes and Reminders

Free-text notes autosave. Use them for qualitative constraints the matrix cannot express well, for example:

- Early feedback slot needed  
- 1xLong with a SNG judge  
- Different feedback type in semis vs finals  

These notes are included in the **Preference Check** PDF.

### Resize

On desktop, drag the panel’s left edge to widen or narrow it (within a sensible min/max).

---

## 12. Working the grid

### Time axis

- About **3.5 hours** of slots in **5-minute** increments  
- Thicker lines on the hour  
- Click the **first time label** to edit the grid start (`HH:MM`, Enter to save, Escape to cancel). Tooltip: **Click to edit start time**  

### Session blocks

- Show entrant name (and room when judges visit groups)  
- Bottom-left **•** selects / deselects that entrant for highlighting  
- **Right-click (context menu):** **Change to 1xLong / 3x20 / 3x10** — rebuilds that entrant’s blocks and **unschedules** them so you can place or Populate again  
- Colors: default gray; selected blue; avoid-related highlight; yellow/red conflict styling  

### Dragging

| Action | Result |
|--------|--------|
| Drag from **Unassigned** onto a cell | Schedule at that time/judge (amber preview; blocked if illegal) |
| Drag a scheduled block | Move it |
| Drop on **Unassigned** | Unschedule (**Drop here to unschedule session**) |
| Hover another **same-type** scheduled block ~1 second, then drop | **Swap** positions (amber pulse while armed) |
| Drag empty grid area | Marquee multi-select (sky rectangle / rings) |
| Drag one selected block | Move the whole selection together |

While dragging/selecting a group you typically see:

- That group’s other sessions highlighted  
- Groups they conflict with highlighted  
- Preferred judges badged on headers  

You can often optimize **without** opening Preferences—everything you need is painted on the grid.

### Unassigned Sessions

Pool of Included groups not currently on the timeline. Empty copy: **No entrants included in schedule yet.** Context menu for type changes works here too.

### Judge load

Each judge header shows how much time is assigned. **More than 120 minutes** raises a yellow alert. **Total Length** for the whole event also warns in red past two hours of span.

### Changing types mid-stream

1. Context-menu change type (block goes unscheduled)  
2. Either place manually, or Clear + Populate  
3. Remember: Populate never invents types; it only places the types you already set  

---

## 13. Alerts and critical conflicts

Banners appear above the grid. Together with the Preferences panel, they let you get creative while still **quantifying** trade-offs.

### Critical Scheduling Conflicts (red) — stop Print & Publish

| Example message | Meaning |
|-----------------|---------|
| **{name} has overlapping sessions** | Same entrant in two places at once |
| **Room {n} has overlapping sessions** | Hard room double-book (when judges visit groups; longer sessions overlapping) |

Fix these before distributing paper or publishing a code.

### Scheduling Alerts (yellow) — advisory

These will not block Print/Publish. Change them for protocol if you want; they will not stop you.

| Example message | Meaning |
|-----------------|---------|
| **{name} is receiving multiple feedback sessions in the same category ({SNG\|MUS\|PER})** | Same category twice |
| **Sessions ending after midnight for: …** | Schedule runs past midnight |
| **Room {n} has overlapping 3x10 sessions** | Softer room overlap (3x10s) |
| **Room {n} may need transition time added before group {name}** | Tight gap (within ~10 minutes) that may need padding |
| **Judge {name} is scheduled for {Xh Ym} of sessions** | Judge load over **2 hours** |

Preference-panel reds (avoid conflicts, mismatched types) are a separate, always-visible trade-off view. **Zero red is not always possible.** The goal is awareness, not a perfect score.

### Preflight checklist

The **Preflight** button (between Populate/Clear Grid and Print) catches the things that are easy to miss and that the banners and Preferences panel don’t flag. Click it before printing; it checks the round as it stands and keeps updating while open. It never blocks Print or Publish.

| Check | What to look for |
|-------|------------------|
| **Feedback round title** | The top of the panel reads **Feedback round title:** followed by the title (or *not set*, with a warning). Set it in Settings → Feedback Round; printouts and published pages use it |
| **Publish code prefix** | Flagged only when none is set (Settings → Publish code prefix) |
| **Room numbers** | **Groups moving to Judges:** every active judge needs a room. **Judges moving to Groups:** every included group needs a room. Lists who is missing one |
| **O/As** | Lists included groups with no O/A (semi-final or final) |
| **Quartet finals O/As** | If no quartet has an **O/A Final**, asks **Is this feedback round after the quartet finals?** Answer **Yes** and it flags the missing finals O/As; **No** clears it |
| **Sessions not on the grid** | Groups with sessions still in Unassigned — they won’t appear on any printout |
| **No session type chosen** | Included groups with no Preference default to **3x20**; confirm that’s what they want |
| **Start time** | Shown for a quick sanity check against the event schedule |

---

## 14. Export and backup

**Import/Export** (header or **E**).

### Export

- **Export to File** downloads JSON: judges, entrants, settings, session blocks, preference notes, and (when published) the publish code + edit token  
- Filename: `{Feedback Round}-{YYYYMMDD-HHMM}.json`  
- Success: **Data exported successfully!**  
- Anyone with the file can update that published schedule — treat it as a full backup, not a public handout  

### Import

- **Choose File to Import** — `.json` only  
- **Replaces all current data**, then reloads after a short success message  
- If the file includes publish credentials, they are restored so **Publish** can update the same code  
- If this browser already has a different code, or the file has none, you're asked whether to keep this browser's code (see [Preview and publish](#17-preview-and-publish))  
- Bad files: **Failed to read file…** / structure errors  

### Best practice

1. Keep a **base contest file** (judges + full roster + preferences)  
2. Duplicate / re-import and carve each feedback round (quartet semis, quartet finals, chorus, etc.) from that base  
3. Export again after major edits **before** Complete Reset or length changes  

Email the JSON to a colleague for review or co-editing. They import on their machine (full replace, including publish identity when present). To hand over only the code, share it with its edit token and use **Use an existing code** instead.

---

## 15. Printable reports

Available when sessions exist and **no red conflicts**. The main **Print** button always prints the **Feedback Matrix**. The dropdown opens one report at a time:

| Report | Contents |
|--------|----------|
| **Feedback Matrix** | Full time × judge grid (`Schedule Matrix` + Feedback Round). Cells show name and duration; judge rooms when groups move. Legal landscape |
| **Preference Check** | Snapshot of the Preferences panel (summary pills, table, byes, **Notes and Reminders**). Expect this in contest reporting packages |
| **Judge Schedules** | One page per judge. Time, entrant (`*` = first preference), session type, room/O/A as applicable, **BYE** rows |
| **Entrant Schedules** | One page per entrant. Time, judge (with category), type, room when relevant, **BYE** rows |
| **Entrant Sched. Labels** | Avery-style labels (~10 per page): name, room, timed judge lines |
| **Flow Document** | Minute-by-minute operational flow: starts, moves, finishes, byes, five-minute notices (two-minute for 3x10), **(ROOM MISSING)** flags when needed |
| **Feedback Announcements** | Groups clustered by first start — bullet list with room (or TBD) for reading aloud / posting |
| **Shared Room Guide** | **Judges moving to Groups only.** Minimum rooms needed, each scheduled group’s **Performers** count, and which other groups can share a room (no hard session overlap and no overlapping overall windows that would force mid-schedule swaps). Soft 3x10 overlaps are allowed for sharing; transition-gap warnings stay on the grid |

---

## 16. Assigning rooms when judges visit groups

When **Session Format** is **Judges moving to Groups**, each group stays put and judges travel. Groups need room assignments on the entrant **Room** field so the matrix, labels, announcements, and published schedules show where to go.

This is usually **not** a crunch-time task. Do it ahead of the contest weekend—often using **previous contest results / placements** to decide which groups get first pick of rooms—so you have breathing room to match capacities and sharing pairs calmly.

### Suggested workflow

1. Build (or import) a schedule with **Judges moving to Groups** and clear any **red** conflicts  
2. **Print → Shared Room Guide** — note the **Minimum number of rooms**, each group’s performer count, and **Can share room with** lists  
3. Get your venue’s **room list and capacities** (from the hotel, school, or contest site)  
4. Open **Manage Entrants** and assign **Room** values, using:
   - **Performers** vs room capacity  
   - Sharing partners from the Shared Room Guide (groups that can occupy the same room without mid-schedule swaps)  
   - Priority / placement from prior results when demand exceeds ideal rooms  
5. Re-check the grid for **Room … overlapping sessions** (red) or soft 3x10 / transition alerts (yellow) after rooms are filled in  
6. Reprint announcements, labels, and entrant schedules once rooms are set  

Sharing is about **time windows**, not just simultaneous sessions: if one group’s first-start-to-last-end window overlaps another’s, the guide will not list them as shareable even when individual sessions do not collide—swapping groups in and out of a room mid-block is not realistic on site.

---

## 17. Preview and publish

Publishing uploads the **current** scheduled grid so others can open it with a short code—no admin UI, no login for viewers.

### Before you publish

1. Clear all **red** conflicts  
2. Set **Feedback Round** (hub title)  
3. Optionally set **Publish code prefix** (e.g. district code or similar)  

### Reserve a code ahead of time

Use this when attendees need the code before the schedule exists (printed programs, emails).

1. Import judges, then **Settings → Publishing → Reserve a code**
2. A **Feedback Round** name (top of Settings) is required. It's the title attendees see
3. Attendees who open the code see the round name and **Coming soon**
4. Build the schedule as usual, then **Publish**. It goes to the same code

Settings → Publishing also shows this browser's **Publish Code** and **Edit Token**, each with a copy button. The token is hidden; click it to reveal it if you need to hand ownership to someone. Anyone with the code and token can change the published schedule.

### Use an existing code

To take over a code on another device without an export file: **Settings → Publishing → Use an existing code** (**Use a different code** if this browser already has one; the link is at the bottom of the Publishing box). The **Publish Code** and **Edit Token** values turn into input fields in place; **Cancel** or **Escape** puts them back. Enter the code and paste its **Edit Token** from Settings → Publishing on the original device (the copy button works without revealing it). The server checks they match before anything is saved; nothing is published until you click **Publish**.

| Message | Meaning |
|---------|---------|
| That edit token doesn't match this code | Wrong token, or the code belongs to someone else |
| No live schedule at that code | The code was never published, or expired more than a year ago |
| …has expired. It's saved here; Publish to restore it | The token still owns the expired code. **Publish** brings it back |

The edit token only lets you publish to the code. To keep editing the schedule itself, import the export file.

### Publish menu

Shown once judges exist. Publishing with no scheduled sessions posts the **Coming soon** page.

| Action | Behavior |
|--------|----------|
| **Publish** / **Publishing…** | If this browser already published a code, **updates** that code (same edit token). Otherwise mints a new six-character code |
| **Publish as new** | Always creates a **new** code and token (old code remains until it expires). Asks first if this browser already has a code |
| **Preview** | Opens `/preview` using **local** data only — dry run of the public UI without uploading |

After a successful publish you see a status line: one status label, then the code (link opens in a new tab) and a **copy** control. Hover the label for what to do next.

| Status | Meaning |
|--------|---------|
| **Live** | The published schedule matches what's on screen |
| **Reserved** | The code shows **Coming soon** and you have nothing scheduled yet |
| **Reserved, not yet published** | The code shows **Coming soon** and you now have sessions to publish. **Publish** is highlighted |
| **Unpublished changes** | You've changed something attendees can see since the last publish. **Publish** is highlighted |
| **Updated on another device** | Someone published this code from another browser or an imported export after your last publish here |
| **Expired** | The code has expired. **Publish** brings it back with the same code |
| **Edit token rejected** | This browser's token doesn't own the code. Use **Publish as new** |
| **Published** | Published before status tracking existed, or the server couldn't be reached. Publish once to start tracking |

If you publish with no scheduled sessions over a code that currently shows a schedule, you're asked to confirm first.

Only what attendees see counts as a change. Preference notes and unscheduled sessions don't count as unpublished changes.

### Common errors

- **Cannot update this schedule (edit token rejected). Use “Publish as new”.** — credentials don’t match the server (different browser, cleared storage, etc.)  
- **Could not publish: too many code collisions** — rare; try again  
- **Publish failed** / not found — network or server issue  

Publish credentials (`code` + edit token) are stored in this browser so **Publish** can update the same code later. They are also written into the JSON export so another device can take over the same published listing after import.

When you import a file and this browser already has a code:

| File contains | You're asked |
|---------------|--------------|
| The same code | Nothing. Import proceeds |
| A different code | **Use** the file's code or **Keep** this browser's |
| No code | **Keep** this browser's code (default) or **Clear it** |

**Complete Reset** names the code this browser will lose. Export first if you still need to update it.

### Lifetime

Published schedules expire **90 days** after the last publish. Viewing a schedule does not extend it; publishing again resets the 90 days. Viewers of an expired code see **Schedule not found or expired.**

After a code expires, it stays reserved for its owner for **one more year**: only the original edit token (this browser, or an export that carries it) can publish to it again. After that year the code is released.

### Preview vs published

| | Preview | Published |
|---|---|---|
| Data | This browser’s localStorage | Server snapshot for the code |
| URL | `/preview`, `/preview/{person}` | `/{code}`, `/{code}/{person}` |
| For the venue? | No — admin dry run | Yes — share code, link, or QR |
| Back link | **← Back to create** | Hub / home for entering another code |

---

## 18. Published hub and person pages

### Hub (`/{code}` or `/preview`)

- Title: Feedback Round name, or **Feedback Schedule**  
- **QR code** button → dialog **Scan to open schedule** (shows the URL; Escape or backdrop closes)  
- **Refresh** reloads the page  
- **Download full grid PDF** (matrix-style packet; **Preparing PDF…** while working)  
- Tabs: **Entrant Schedules** / **Judge Schedules** (judges listed as `Name (CAT)`)  
- Reserved code with nothing scheduled: round name plus **Coming soon** (no tabs or PDF)  
- Updates can take up to a minute to appear on a phone that already had the page open

### Person page

- **Feedback Schedule for {name}**  
- **Room:** and **Session Type:** when that person has a single fixed room / uniform type  
- Table columns as needed: **Time**, **Judge** or **Entrant**, **Session Type**, **Room**, **O/A**  
- Gap rows appear as italic **BYE (N min)**  
- **← Back to schedule** returns to the hub  
- Preview also offers **← Back to create**  

Errors: **Loading schedule…**, **Person not found.**, **No sessions scheduled.**, load/expiry messages as on the hub.

---

## 19. Live session timer and sounds

On person pages, when wall-clock time falls inside a real (non-bye) session:

### Countdown

- Appears **above** the timetable  
- Label **Current session**, large remaining time, counterpart name and time range  
- **Normal** (&gt; 5 minutes): plain text, no box  
- **Warning** (≤ 5 minutes): yellow box  
- **Critical** (≤ 2 minutes): red box  
- Published times before noon also arm the countdown **twelve hours later** (e.g. `10:00–10:20` runs at 10:00 **and** 22:00 wall clock). Labels still show the stored times—no AM/PM. Military evening times such as `22:00` do **not** also fire in the morning. Prefer correct military / extended start times on create so late-run checks (e.g. **Sessions ending after midnight**) stay accurate.

### Screen Wake Lock

While a countdown is active, the page requests a **screen wake lock** (supported browsers) so the phone is less likely to sleep mid-session. Leaving the session window releases it.

### Sounds (judge schedules only)

Top-right of the timer:

| Control | Behavior |
|---------|----------|
| Single click | Toggle sounds on/off (default **off**) |
| Double-click | Demo: warning tone, **3 second** pause, done tone |

When enabled:

- **Warning** (~2s ascending just barbershop seventh): at **5:00** remaining for `3x20` / `1xLong`, or **2:00** for `3x10`  
- **Done** (~5s descending barbershop seventh): when that session ends  

Browsers require a user gesture to unlock audio—that’s why the toggle exists. Thresholds that already passed while muted are **not** replayed when you turn sound on later (only fresh crossings fire).

Entrant person pages show the countdown and wake lock but **not** the sound button.

---

## 20. Keyboard shortcuts and tips

| Shortcut | Where | Action |
|----------|-------|--------|
| **P** | Create (not while typing in a field) | Toggle Evaluation Preferences panel |
| **E** | Create | Open Import/Export |
| **Enter** / **Escape** | Editing grid start time | Save / cancel |
| **Enter** | Groups to Avoid field | Add the matching group |
| **Escape** | QR dialog | Close |

### Practical tips

- Export JSON before **Complete Reset**, length changes, or major Clear + Populate experiments  
- Use **Preview** before the first Publish of the weekend  
- If **Publish** can’t update, check **Settings → Publishing** (or import an export that carries the code) before using **Publish as new**: a new code means re-sharing it  
- Reserve the code early if it goes in a program or email; attendees see **Coming soon** until you publish  
- Preference **Notes** are the place for protocol that isn’t in the CSV or is session-specific in the CSV  

---

## 21. Data stored in this browser

| Storage key (conceptually) | Contents |
|----------------------------|----------|
| Judges | Names, categories, rooms, active |
| Entrants | Full roster and preferences |
| Settings | Start time, lengths, movement, Feedback Round, code prefix |
| Session blocks | Types and placements |
| Preference notes | Notes and Reminders text |
| Theme | Light / dark |
| Publish credentials | Code + edit token for updates, plus last publish time, expiry, and a fingerprint used for the status line |

**Not** persisted: sound on/off, multi-select state, preferences panel open/width, PWA “Later” dismissals.

Clearing site data in the browser wipes the unpublished schedule. Export first.

---

## 22. End-to-end checklist

1. Install the PWA on the admin laptop; confirm offline / update prompts once online  
2. **Create a schedule**  
3. Import **Assignments Report** (judges)  
4. **Manage Entrants** → import **DRCJ**, then **Eval Preferences**  
5. **Settings:** Feedback Round, movement, start time, lengths, optional publish prefix. **Reserve a code** (Settings → Publishing) if attendees need it before the schedule is ready  
6. Set priority (drag or sort by score); **Include** this round’s groups  
7. **Populate Grid**  
8. Open Preferences (**P**) — review Good / Conflicts / Unassigned; add Notes  
9. Drag, swap, multi-select, and type-change as needed  
10. Clear **red** conflicts; decide which **yellow** alerts you’ll accept  
11. If **Judges moving to Groups:** print **Shared Room Guide**, gather room capacities, assign entrant **Rooms** (ideally ahead of contest using prior placements for priority)  
12. Run **Preflight** — title, room numbers, O/As, anything left in Unassigned  
13. **Export** JSON backup  
14. Print Matrix, Judge/Entrant schedules, Labels, Announcements, Flow, Preference Check, Shared Room Guide as needed  
15. **Preview**, then **Publish**; copy code; generate QR from the hub  
16. Brief judges: open their person link, leave the page up during sessions, optionally enable timer sounds  
17. Re-**Publish** whenever the status line says **Unpublished changes** so phones see the update (codes stay live 90 days after the last publish)  

---

## 23. Questions and expertise

Between alerts, critical conflicts, and the Preferences panel, you can feel confident getting as creative as the venue allows—and still **show the trade-offs** you made.

There will always be considerations that aren’t in the tool. That’s why you’re the expert. Use Notes, manual placement, and your knowledge of the constraints and building logistics to optimize giving people more of what they asked for.

For bugs, ideas, or contributions, use the **Open Source** link in the footer / the GitHub repository.
