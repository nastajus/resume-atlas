<p align="center">
  <img src="resume-browser/public/brand/resume-atlas-emblem-detailed.png" width="260" alt="Detailed Resume Atlas document-and-compass emblem" />
</p>

<h1 align="center">Resume Atlas</h1>

<p align="center"><strong>Navigate every version. Find the right story.</strong></p>

Resume Atlas is a local, read-only browser for a long-running résumé archive. It turns a folder hierarchy of Word, PDF, and Markdown documents into a focused reading interface with fast navigation, format-aware previews, and comparison signals.

![Resume Atlas library, with the archive tree and job-family filters](docs/screenshots/resume-atlas-library-140.png)

## Why it exists

A résumé archive quickly becomes difficult to navigate: versions are spread across years and job families, filenames grow descriptive, and the same document may exist as DOCX, PDF, and Markdown. Resume Atlas keeps that history intact on disk while making it practical to browse one document at a time.

The server discovers supported files at runtime, so adding, moving, or renaming archive folders does not require maintaining a separate manifest. Source documents are never modified by the application.

## Feature tour

- **One focused reader:** preview DOCX, PDF, and Markdown files without leaving the archive.
- **Archive-aware navigation:** browse the real folder tree, search filenames, switch between résumé-only and all-document scopes, or filter by inferred job family and file format.
- **Responsive workspace:** resize or collapse the sidebar, hide interface chrome, fit fixed pages to the reader, use readability wrapping where appropriate, and pan wide documents.
- **Useful comparison signals:** the bottom shelf shows lightweight filename/folder/job-family similarity. DOCX files also receive a file-specific browser-rendering confidence estimate.
- **Format identity:** optional canvas tints distinguish Word, PDF, and Markdown at a glance. Markdown can switch between Atlas and VS Code-inspired presentation.
- **Persistent personal organization:** locally stored markers, sidebar preferences, filters, and view options survive reloads without changing source files.
- **Keyboard and wheel friendly:** previous/next actions, hover scrolling, Shift+wheel horizontal movement, and fixed action placement support rapid review.

### PDF: fixed-layout reference

![Page two of a three-page 3D visualization résumé PDF, showing its portfolio images](docs/screenshots/resume-atlas-pdf-page-2-140.png)

PDFs remain fixed-layout documents and use the browser's native PDF viewer. Page geometry, typography, and image placement therefore stay much closer to the exported source than a converted Word preview. Resume Atlas can also add missing web, email, and telephone link annotations to the in-memory preview without modifying the original PDF.

### DOCX: browser conversion with compatibility scoring

![A software DOCX preview with its rendering-compatibility explanation and similar-resume cards](docs/screenshots/resume-atlas-docx-compatibility-140.png)

DOCX previews preserve document content, basic structure, tables, and stored image dimensions using server-side HTML conversion. The amber rendering card in the bottom shelf explains conversion warnings for the selected file; neighbouring cards use relative similarity scores to make adjacent versions easier to find.

The DOCX score estimates **browser-preview compatibility**, not résumé quality. It considers converter warnings, tables, and image-dimension information. Even a high score is not a guarantee of Word-identical layout: font substitution, pagination, floating objects, text boxes, and complex positioning can differ. For final layout review, open the original DOCX or compare an exported PDF.

### Similar-resume scoring

The circular percentages in the bottom shelf are deliberately lightweight navigation signals. Resume Atlas tokenizes each candidate's title, folder path, and inferred job-family labels; compares token overlap; adds a small boost when both documents share a job family; and caps the result at 98%. Common archive words such as “resume,” “copy,” and the owner's name are ignored.

The ring colours describe **relative position within the eight displayed neighbours**, not absolute quality thresholds:

- Green identifies the closest third of the current neighbour list.
- Amber identifies the middle, related third.
- Red identifies the loosest third still included in the shelf.

The score does not inspect résumé prose, ATS suitability, writing quality, or market fit. It is best understood as a quick route to likely variants, with the percentage exposing how strong that filename/folder/category signal happens to be.

### Conditional table guides

![The document context menu showing Full table guides and their green outlines](docs/screenshots/resume-atlas-document-menu-140.png)

Converted Word tables can be difficult to recognize when their original borders do not survive conversion. **Table guides** are a browser-only diagnostic layer with three states:

- **None** removes the browser-added outlines for the cleanest and most realistic reading view. The menu state is labelled red to signal that guides are disabled; it does not draw red borders on the résumé.
- **Hover** keeps the page clean until the pointer is over a table, then reveals that table and its cells in amber.
- **Full** keeps every detected table and cell outlined in green, making hidden layout structures obvious while inspecting conversion.

These colours never modify the DOCX and should not be interpreted as part of its design. The primary DOCX screenshot above uses **None**, while this screenshot demonstrates **Full**.

### Context controls and filtering

![The sidebar context panel with display density, shadow, format-filter, and zoom controls](docs/screenshots/resume-atlas-sidebar-filters-140.png)

Right-click the sidebar to configure its header, hierarchy, multiline titles, marker palette, shadow extracts, Word/PDF/Markdown filters, and interface text size. The menu stays open while several settings are adjusted and closes with **OK** or an outside click.

Right-click the reading area for document-specific options: open the source, tint the canvas by format, fit a fixed page, choose the table-guide state shown above, or switch Markdown presentation. The top action row remains reserved for frequent reading and navigation controls.

The enlarged screenshots use Resume Atlas's 140% interface-text setting and a 1800×1200 capture for legibility. The original 100% reference captures remain in `docs/screenshots/`.

## Quick start

Requirements: Node.js 18 or newer and npm.

### Windows launcher

Double-click **`Resume Atlas.cmd`** in the repository root. The launcher installs locked dependencies when needed, starts the verified local server invisibly in the background on port `43117`, opens Firefox, and closes its own command window immediately. Runtime logs and the background process ID are stored under `%LOCALAPPDATA%\Resume Atlas`.

To browse an archive stored elsewhere, pass its folder as the first argument:

```powershell
& ".\Resume Atlas.cmd" "C:\path\to\your\private-resume-archive"
```

The `RESUME_ATLAS_ARCHIVE_DIR` and `RESUME_ATLAS_PORT` environment variables still override the defaults. Set `RESUME_ATLAS_NO_BROWSER=1` before launch when the server should start without opening Firefox. `RESUME_ATLAS_STATE_DIR` can override the log/PID directory.

### npm

```powershell
cd resume-browser
npm install
npm start
```

Open the verified local address printed by the server, normally <http://127.0.0.1:4173>. If that port is occupied, Resume Atlas selects the next available port.

By default, the application treats the directory above `resume-browser/` as the archive. To keep the application and personal documents separate, set an explicit archive directory before starting it:

```powershell
$env:RESUME_ATLAS_ARCHIVE_DIR = "C:\path\to\your\private-resume-archive"
npm start
```

On startup—and whenever Refresh is pressed—Resume Atlas scans that directory for `.docx`, `.pdf`, and `.md` files while ignoring Office lock files and application internals. The private Research directory is optional and is not part of the public showcase repository.

### VS Code + Firefox

Open the repository in VS Code, choose **Resume Atlas: Firefox** from **Run and Debug**, and press `F5`. The checked-in launch configuration starts the correct server on port `43117`, verifies its identity, and opens it in Firefox.

## Main controls

| Control | Behaviour |
| --- | --- |
| Search / job-family chips | Narrow the visible archive without changing files. |
| Résumés / All documents | Switch between inferred résumé files and the complete supported archive. |
| Sidebar edge / collapse button | Resize the tree or give the reader the full window. |
| Bottom bar | Show or hide DOCX reliability and similar-document cards. |
| Wrap | Enable readability reflow for HTML previews; PDF pages remain fixed-layout. |
| Fit | Scale a fixed page to the available reader width. |
| Focus | Reduce interface chrome while retaining essential navigation. |
| Previous / Next | Move through the current filtered result set. |
| Right-click sidebar | Configure file types, shadow extracts, tree density, titles, markers, zoom, and sidebar header. |
| Right-click document | Open the original, change Markdown style, toggle format tint or table guides, and fit the page. |

Most interface preferences are stored in browser `localStorage`; they are specific to the local origin and do not alter the archive.

### Detailed and compact reading modes

The default detailed workspace keeps the global header, document title and metadata, action row, sidebar, and comparison shelf visible. It is best for filtering and comparing versions.

**Focus** (`F`) switches to a compact reading mode: the global header collapses, the document title becomes a small persistent label, and the bottom comparison shelf is removed to maximize vertical reading space. The sidebar remains available for navigation and can be hidden independently with its collapse button, which centers the document in the full reader width.

**Wrap** (`W`) is a readability aid for converted HTML; it allows DOCX and Markdown content to reflow to the available width. Fixed-page mode is the more realistic layout reference. PDFs never reflow—the control switches them between fit-to-reader and fixed-page sizing.

### Keyboard shortcuts

Shortcuts are ignored while typing in a search or text field.

| Key | Action |
| --- | --- |
| `/` | Focus archive search. |
| `J` or `↓` | Open the next document in the current filtered result set. |
| `K` or `↑` | Open the previous document in the current filtered result set. |
| `F` | Toggle compact Focus reading mode. |
| `W` | Toggle readable wrap / fixed-page mode. |
| `[` / `]` | Decrease / increase interface text size. |
| `Esc` | Close an open context menu. |

Previous/Next buttons also react to wheel input while hovered, and Shift+wheel pans horizontally in wide sidebar or document areas.

### Original-file access

**Open original** is available from the document context menu and file-row context menu. It opens the source through a read-only local endpoint. Resume Atlas does not currently include a “Reveal in File Explorer” action; the browser can open the file itself, but not select its containing folder.

## Architecture

```text
resume-atlas/
├── docs/screenshots/           # GitHub feature screenshots
├── .vscode/launch.json         # Firefox Run and Debug configuration
└── resume-browser/
    ├── public/                 # Browser UI (HTML, CSS, JavaScript)
    ├── server.js               # Express scanner, converters, and file APIs
    └── package.json
```

The Express server exposes metadata and read-only preview endpoints. Mammoth converts DOCX content, Markdown-It renders Markdown, the browser displays PDFs, and PDF tooling adds missing URL annotations to an in-memory preview without changing the original file.

## Development

```powershell
cd resume-browser
npm run check
npm run dev
```

`npm run check` performs JavaScript syntax checks. `npm run dev` restarts the local server when `server.js` changes.

## Personal archive versus public project

The original development repository is **not cleanly separated**: it contains both the Resume Atlas application and the personal archive it was built to browse, including historical content in Git. The application itself is isolated under `resume-browser/` and now accepts a private external archive through `RESUME_ATLAS_ARCHIVE_DIR`.

The public `resume-atlas` repository contains only the application, presentation assets, and development configuration. The real résumé archive should remain in a private directory or private repository and be supplied through the environment variable above. Simply deleting personal documents in a later commit is insufficient because they remain recoverable from earlier Git history.

Before publishing any derived repository, review both the current tree and full history for phone numbers, email addresses, physical locations, employment details, third-party résumés, and generated exports. The screenshots in this repository are also real archive views and should be reviewed as publishable content.

Resume Atlas binds to `127.0.0.1` and is designed for local use. It does not provide authentication or a hardened public-hosting boundary. Do not expose the server directly to the internet.

## Status and direction

The browsing experience is functional. Market guidance, NOC/TEER integration, best-fit ranking, and ATS-oriented scoring are intentionally scaffolded rather than implemented. Similarity and DOCX confidence are navigation aids, not hiring or résumé-quality judgments.

