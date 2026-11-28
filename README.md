# River Fish Explorer

A Flask and D3.js website for exploring the supplied Environment Agency freshwater fish surveys. It follows the Part 1 proposal, using Flask for the server and D3 for the interactive graphics.

## Run locally

Install Python 3.10 or newer. Extract the ZIP and open a terminal in the folder containing `app.py`.

Windows PowerShell:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe app.py
```

macOS or Linux:

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python app.py
```

Open http://127.0.0.1:5000 in a browser. The first launch builds the SQLite database from the three included CSV files. The charts run locally using the included D3 bundle. An internet connection is needed to install Flask. Press Ctrl+C to stop Flask. To rebuild the database, stop Flask, remove the generated `data/surveys.sqlite3` and run the app again.

## Explore the site

- Open **Dashboard** to combine site, species and inclusive survey dates. Use **Apply** to update the views or **Reset** to clear the filters.
- Use the species selector above the histogram to change which individual fork lengths are displayed.
- Choose a marker in the British National Grid map to open a site. The map uses a coordinate grid without a basemap.
- Open **Sites**, choose a location and use its survey selector to compare the records and methods for different surveys.
- Use the table search to narrow the visible rows. **Download filtered CSV** exports the applied site, species and date selection.
- Open **About the Data** for the source and interpretation notes.

## Source and dependencies

| File or dependency | Role |
| --- | --- |
| `app.py` | Flask page routes, validated filters, parameterised queries, JSON API and CSV export. |
| `data_store.py` | Reads the original CSV files and links sites, surveys, species, catches and measurements by their source identifiers. |
| `templates/` | Jinja templates with shared navigation. |
| `static/dashboard.js` | Fetches selected records and updates the D3 charts, map and accessible tables. |
| Flask and Jinja | Supply HTTP routing, request handling and HTML escaping. They avoid maintaining a custom HTTP server and template engine. |
| D3.js 5.9.2 | Supplies scales, axes, bins, SVG data binding and interaction. The project still defines the chart layout, data grouping and marker behaviour. See `static/D3-LICENSE.txt`. |
| SQLite, `csv` and browser Fetch | Built-in components for a portable database, CSV handling and asynchronous requests. A separate database server or frontend framework would add setup for this small, read-only export. |

## Data checks

The files contain 10 sites, 54 catch rows and 596 distinct length records. The catch chart sums `ALL_RUNS` only where an exact count exists for a named species or taxon. The source's explicit zero-catch survey is displayed as zero in the records table. Blank counts are retained as missing values and observed abundance labels are preserved. Measurements are linked by `SURVEY_SPECIES_ID`, and `LW_MEASURED_ID` identifies each measured fish. The histogram groups integer fork lengths into 25 mm bins.

## Coursework rubric

| Criterion | Implementation and evidence |
| --- | --- |
| Flask server /20 | `app.py` serves pages, validates filters, returns JSON at `/api/records` and generates filtered CSV. |
| Data-driven dashboard /20 | The dashboard uses the API to update summary cards, D3 charts, the location map and the records table. The site directory links to dashboard views with the site preselected. |
| User interface and experience /15 | Shared navigation, responsive layout, labelled controls, keyboard-operable map markers, chart data tables, loading and empty states. |
| Template language | Jinja inheritance in `templates/base.html`, with loops and conditional rendering in page templates. |
| Client storage and offline mode | Local storage preserves filters and a complete copy of the supplied dataset. A service worker caches the dashboard and core pages. |
| Server-side persistence | `data/surveys.sqlite3` survives Flask restarts. It is built from the original CSV files on the first run. |
| Browser APIs and extensions | Service Worker and Cache Storage keep the interface available offline. Blob and XMLSerializer export a standalone SVG histogram. Additional project features include the interactive grid map, survey detail views and filtered CSV export. |
| Professional skills | Git history, separate source/data/template directories, dependency declaration and setup documentation. |

### Demonstrate offline mode

1. Start Flask and open the dashboard at http://127.0.0.1:5000. Wait for the results.
2. Apply a filter. Close the browser completely, then stop Flask.
3. Reopen the browser and enter the same dashboard address. The saved filter and data are restored. Apply a different filter and export a length chart as SVG to demonstrate offline interaction.

Offline access requires an initial online visit with storage enabled. Service workers work on localhost or HTTPS. Individual site detail pages are cached after visiting them while the worker is active. CSV export requires Flask.

### Inspect the Git history

From the extracted folder, use `git clone coursework-history.bundle RiverFishExplorer-git`, then `git -C RiverFishExplorer-git log --oneline`. The bundle records the existing implementation as a baseline and the subsequent rubric updates. It represents the history created for this package.
