"""Import the supplied CSV snapshot into a relational SQLite database."""
import csv
import sqlite3
from contextlib import closing
from tempfile import TemporaryDirectory
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATABASE = ROOT / "data" / "surveys.sqlite3"


def rows(kind):
    path, = (ROOT / "data").glob(f"FW_Fish_{kind}_*.csv")
    with path.open(encoding="utf-8-sig", newline="") as source:
        yield from csv.DictReader(source)


def connect(path=DATABASE):
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    return db


def build():
    # Publish the generated database only after a complete, successful import.
    with TemporaryDirectory(dir=DATABASE.parent) as directory:
        path = Path(directory) / DATABASE.name
        import_snapshot(path)
        path.replace(DATABASE)


def import_snapshot(path):
    with closing(connect(path)) as db, db:
        db.executescript("""
            CREATE TABLE sites (id INTEGER PRIMARY KEY, name TEXT, river TEXT,
                grid TEXT, easting INTEGER, northing INTEGER);
            CREATE TABLE surveys (id INTEGER PRIMARY KEY, site INTEGER REFERENCES sites(id),
                date TEXT, method TEXT);
            CREATE TABLE species (id INTEGER PRIMARY KEY, name TEXT, scientific TEXT);
            CREATE TABLE catches (id INTEGER PRIMARY KEY, survey INTEGER REFERENCES surveys(id),
                species INTEGER REFERENCES species(id), exact INTEGER, abundance TEXT, zero INTEGER);
            CREATE TABLE measurements (id INTEGER PRIMARY KEY, catch INTEGER REFERENCES catches(id),
                length INTEGER);
        """)
        for r in rows("Sites"):
            db.execute("INSERT INTO sites VALUES (?, ?, ?, ?, ?, ?)", (
                r["SITE_ID"], r["SITE_NAME"], r["SITE_PARENT_NAME"], r["SITE_RANKED_NGR"],
                r["SITE_RANKED_EASTING"] or None, r["SITE_RANKED_NORTHING"] or None))
        for r in rows("Counts"):
            db.execute("INSERT OR IGNORE INTO surveys VALUES (?, ?, ?, ?)", (
                r["SURVEY_ID"], r["SITE_ID"], r["EVENT_DATE"], r["SURVEY_METHOD"]))
            species = r["SPECIES_ID"] or None
            if species:
                db.execute("INSERT OR IGNORE INTO species VALUES (?, ?, ?)", (
                    species, r["SPECIES_NAME"], r["LATIN_NAME"]))
            zero = r["ZERO_CATCH"] == "Yes"
            # The source flags whole surveys with zero catch separately.
            exact = 0 if zero else (int(r["ALL_RUNS"]) if r["ALL_RUNS"] else None)
            db.execute("INSERT INTO catches VALUES (?, ?, ?, ?, ?, ?)", (
                r["SURVEY_SPECIES_ID"] or -int(r["SURVEY_ID"]), r["SURVEY_ID"],
                species, exact, r["OBSERVED_ABUNDANCE"] or None, zero))
        for r in rows("Individual_Lengths"):
            db.execute("INSERT INTO measurements VALUES (?, ?, ?)", (
                r["LW_MEASURED_ID"], r["SURVEY_SPECIES_ID"], r["FISH_LENGTH"] or None))
