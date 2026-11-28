"""Pages and JSON/CSV endpoints for River Fish Explorer."""
import csv
from datetime import date
from io import StringIO

from flask import Flask, Response, abort, g, jsonify, render_template, request, send_from_directory

from data_store import DATABASE, build, connect

app = Flask(__name__)
if not DATABASE.exists():
    build()


def query(sql, params=()):
    if "db" not in g:
        g.db = connect()
    return [dict(row) for row in g.db.execute(sql, params)]


@app.teardown_appcontext
def close_database(_error):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def sites():
    return query("SELECT * FROM sites ORDER BY name")


def catch_rows(filters):
    conditions, params = [], []
    for key, expression in [
        ("site", "v.site = ?"), ("species", "c.species = ?"),
        ("start", "v.date >= ?"), ("end", "v.date <= ?"),
        ("survey", "v.id = ?"),
    ]:
        value = filters.get(key)
        if value:
            conditions.append(expression)
            params.append(value)
    where = " WHERE " + " AND ".join(conditions) if conditions else ""
    return query("""
        SELECT c.*, v.date, v.method, s.name AS site, s.id AS site_id, s.river,
               p.name AS species_name, p.scientific,
               (SELECT count(length) FROM measurements WHERE catch = c.id) AS measured
        FROM catches c JOIN surveys v ON c.survey = v.id
        JOIN sites s ON v.site = s.id LEFT JOIN species p ON p.id = c.species
    """ + where + " ORDER BY v.date DESC, v.id, p.name", params)


def selection():
    filters = {}
    for key, table in [("site", "sites"), ("species", "species")]:
        value = request.args.get(key, "")
        if value:
            if not value.isascii() or not value.isdecimal() or len(value) > 12:
                raise ValueError(f"Invalid {key}.")
            if not query(f"SELECT id FROM {table} WHERE id = ?", (int(value),)):
                raise ValueError(f"Unknown {key}.")
            filters[key] = int(value)
    for key in ("start", "end"):
        value = request.args.get(key, "")
        if value:
            filters[key] = date.fromisoformat(value).isoformat()
    if filters.get("start", "") > filters.get("end", "9999-12-31"):
        raise ValueError("Start date must be on or before end date.")
    return catch_rows(filters)


@app.get("/")
def home():
    return render_template("home.html", overview=query("""
        SELECT (SELECT count(*) FROM sites) AS sites,
               (SELECT count(*) FROM surveys) AS surveys,
               (SELECT count(*) FROM species) AS species
    """)[0])


@app.get("/dashboard")
def dashboard():
    return render_template("dashboard.html", sites=sites(),
                           species=query("SELECT * FROM species ORDER BY name"))


@app.get("/sites")
def site_list():
    return render_template("sites.html", sites=sites())


@app.get("/sites/<int:site>")
def site_detail(site):
    result = query("SELECT * FROM sites WHERE id = ?", (site,))
    if not result:
        abort(404)
    surveys = query("SELECT * FROM surveys WHERE site = ? ORDER BY date DESC, id DESC", (site,))
    chosen = request.args.get("survey", type=int, default=surveys[0]["id"] if surveys else None)
    survey = next((row for row in surveys if row["id"] == chosen), None)
    if chosen is not None and survey is None:
        abort(404)
    records = catch_rows({"site": site, "survey": chosen}) if survey else []
    return render_template("detail.html", site=result[0], surveys=surveys, survey=survey, records=records)


@app.get("/about")
def about():
    return render_template("about.html")


@app.get("/api/records")
def records_api():
    try:
        records = selection()
    except ValueError as error:
        return jsonify(error=str(error)), 400
    ids = {row["id"] for row in records}
    lengths = [row for row in query("SELECT catch, length FROM measurements WHERE length IS NOT NULL")
               if row["catch"] in ids]
    site_ids = {row["site_id"] for row in records}
    return jsonify(records=records, lengths=lengths, sites=[s for s in sites() if s["id"] in site_ids])


@app.get("/worker.js")
def service_worker():
    # Serving at the root gives the worker access to the site's pages.
    return send_from_directory(app.static_folder, "worker.js", max_age=0)


@app.get("/download")
def download():
    try:
        records = selection()
    except ValueError as error:
        return str(error), 400
    fields = ["site", "river", "survey", "date", "method", "species_name",
              "scientific", "exact", "abundance", "measured"]
    output = StringIO()
    writer = csv.DictWriter(output, fieldnames=fields, extrasaction="ignore")
    writer.writeheader()
    writer.writerows(records)
    return Response(output.getvalue(), mimetype="text/csv",
                    headers={"Content-Disposition": "attachment; filename=river-fish-records.csv"})


if __name__ == "__main__":
    app.run()
