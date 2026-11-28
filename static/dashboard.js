"use strict";

const byId = id => document.getElementById(id);
const form = byId("filters");
const filterNames = ["site", "species", "start", "end"];
const storageKey = "river-fish-filters";
let applied = new URLSearchParams();
let data = null;
let currentRequest;
const snapshotKey = "river-fish-snapshot-v1";

function stored(key) {
    try { return localStorage.getItem(key); } catch { return null; }
}

function remember(key, value) {
    try { localStorage.setItem(key, value); } catch { /* Storage is optional. */ }
}

function filterSnapshot(snapshot, params) {
    const records = snapshot.records.filter(row =>
        (!params.get("site") || String(row.site_id) === params.get("site")) &&
        (!params.get("species") || String(row.species) === params.get("species")) &&
        (!params.get("start") || row.date >= params.get("start")) &&
        (!params.get("end") || row.date <= params.get("end")));
    const catches = new Set(records.map(row => row.id));
    const sites = new Set(records.map(row => row.site_id));
    return {
        records,
        lengths: snapshot.lengths.filter(row => catches.has(row.catch)),
        sites: snapshot.sites.filter(site => sites.has(site.id))
    };
}

function showOfflineState(offline) {
    byId("offline-status").textContent = offline
        ? "Showing the last saved survey dataset. Filters and chart downloads still work."
        : "";
    byId("export").hidden = offline;
}

function table(id, headings, rows) {
    const host = d3.select("#" + id);
    host.selectAll("*").remove();
    if (!rows.length) {
        host.append("p").text("No matching records.");
        return;
    }
    const element = host.append("div").attr("class", "table-wrap")
        .attr("tabindex", 0).attr("role", "region").attr("aria-label", "Scrollable data table")
        .append("table");
    element.append("thead").append("tr").selectAll("th").data(headings)
        .join("th").attr("scope", "col").text(d => d);
    element.append("tbody").selectAll("tr").data(rows).join("tr")
        .selectAll("td").data(d => d).join("td").text(d => d ?? "—");
}

function chart(id, width, height, label) {
    const host = d3.select("#" + id);
    host.selectAll("*").remove();
    return host.append("svg").attr("viewBox", [0, 0, width, height])
        .attr("role", "group").attr("aria-label", label);
}

function axisLabel(svg, x, y, label) {
    svg.append("text").attr("class", "axis-label").attr("text-anchor", "middle")
        .attr("x", x).attr("y", y).text(label);
}

function describeMarks(marks, description) {
    marks.attr("class", "mark").attr("tabindex", 0)
        .attr("aria-label", description).append("title").text(description);
}

function drawCatches(records) {
    const groups = d3.nest().key(r => r.species_name)
        .rollup(rows => d3.sum(rows, r => r.exact))
        .entries(records.filter(r => r.species_name && r.exact !== null))
        .sort((a, b) => b.value - a.value || a.key.localeCompare(b.key));
    table("bar-table", ["Species", "Exact recorded catch"], groups.map(d => [d.key, d.value]));
    if (!groups.length) {
        byId("bars").textContent = "No exact species catches in this selection.";
        return;
    }
    const height = groups.length * 29 + 61;
    const svg = chart("bars", 550, height, "Exact recorded catches by species");
    const x = d3.scaleLinear().domain([0, d3.max(groups, d => d.value) || 1]).nice().range([190, 525]);
    const y = d3.scaleBand().domain(groups.map(d => d.key)).range([8, height - 50]).padding(.25);
    svg.append("g").attr("transform", "translate(190,0)").call(d3.axisLeft(y));
    svg.append("g").attr("transform", `translate(0,${height - 50})`)
        .call(d3.axisBottom(x).tickValues(x.ticks(5).filter(Number.isInteger)));
    const bars = svg.selectAll("rect").data(groups).join("rect")
        .attr("x", x(0)).attr("y", d => y(d.key)).attr("height", y.bandwidth())
        .attr("width", d => Math.max(2, x(d.value) - x(0))).attr("fill", "#117b6b");
    describeMarks(bars, d => `${d.key}: ${d.value} fish recorded`);
    axisLabel(svg, 355, height - 8, "Exact recorded catch (fish)");
}

function drawLengths() {
    const selected = Number(byId("length-species").value);
    const catches = new Set(data.records.filter(r => r.species === selected).map(r => r.id));
    const lengths = data.lengths.filter(r => catches.has(r.catch)).map(r => r.length);
    byId("save-chart").disabled = !lengths.length;
    if (!lengths.length) {
        byId("length-note").textContent = "No individual lengths in this selection.";
        byId("lengths").replaceChildren();
        table("length-table", [], []);
        return;
    }
    const [min, max] = d3.extent(lengths);
    byId("length-note").textContent = `${lengths.length} measured fish · ${min}–${max} mm fork length`;
    const step = 25;
    const lower = Math.floor(min / step) * step;
    const upper = (Math.floor(max / step) + 1) * step;
    const bins = d3.histogram().domain([lower, upper])
        .thresholds(d3.range(lower + step, upper, step))(lengths);
    const interval = d => `${d.x0}–${d.x1 - 1} mm`;
    table("length-table", ["Length group", "Measured fish"], bins.map(d => [interval(d), d.length]));
    const svg = chart("lengths", 550, 272, "Distribution of measured fish lengths");
    const x = d3.scaleLinear().domain([lower, upper]).range([63, 520]);
    const y = d3.scaleLinear().domain([0, d3.max(bins, d => d.length)]).nice().range([215, 18]);
    svg.append("g").attr("transform", "translate(0,215)").call(d3.axisBottom(x).ticks(6));
    svg.append("g").attr("transform", "translate(63,0)").call(d3.axisLeft(y).tickValues(y.ticks(5).filter(Number.isInteger)));
    const bars = svg.selectAll("rect").data(bins).join("rect")
        .attr("x", d => x(d.x0) + 1).attr("y", d => y(d.length))
        .attr("width", d => Math.max(0, x(d.x1) - x(d.x0) - 2))
        .attr("height", d => y(0) - y(d.length)).attr("fill", "#2577a7");
    describeMarks(bars.filter(d => d.length), d => `${interval(d)}: ${d.length} fish`);
    axisLabel(svg, 291, 261, "Fork length (mm)");
    svg.append("text").attr("class", "axis-label").attr("transform", "translate(16,117) rotate(-90)")
        .attr("text-anchor", "middle").text("Measured fish");
}

function drawMap(sites) {
    const points = sites.filter(s => s.easting !== null && s.northing !== null);
    const detail = byId("map-detail");
    detail.textContent = points.length ? "Select a site on the map." : "";
    if (!points.length) {
        byId("map").textContent = "No site coordinates in this selection.";
        return;
    }
    const svg = chart("map", 550, 285, "Survey site locations in the British National Grid");
    const [west, east] = d3.extent(points, s => s.easting);
    const [south, north] = d3.extent(points, s => s.northing);
    const scale = Math.min(420 / Math.max(1000, east - west), 160 / Math.max(1000, north - south));
    const midX = (east + west) / 2;
    const midY = (south + north) / 2;
    const x = d3.scaleLinear().domain([midX - 210 / scale, midX + 210 / scale]).range([95, 515]);
    const y = d3.scaleLinear().domain([midY - 80 / scale, midY + 80 / scale]).range([215, 55]);
    svg.append("rect").attr("x", 95).attr("y", 55).attr("width", 420).attr("height", 160).attr("fill", "#edf7f4");
    svg.append("g").attr("transform", "translate(0,215)").call(d3.axisBottom(x).ticks(5));
    svg.append("g").attr("transform", "translate(95,0)").call(d3.axisLeft(y).ticks(4));
    axisLabel(svg, 305, 264, "Easting (m)");
    svg.append("text").attr("class", "axis-label").attr("transform", "translate(17,135) rotate(-90)")
        .attr("text-anchor", "middle").text("Northing (m)");
    function showSite(s) {
        const link = document.createElement("a");
        link.href = "/sites/" + s.id;
        link.textContent = "Open site details";
        detail.replaceChildren(document.createTextNode(`${s.name} · ${s.river} · ${s.grid} · `), link);
    }
    const markers = svg.selectAll("circle").data(points).join("circle")
        .attr("cx", s => x(s.easting)).attr("cy", s => y(s.northing))
        .attr("r", 7).attr("fill", "#087061").attr("role", "button")
        .style("cursor", "pointer").on("click", showSite)
        .on("keydown", s => {
            if (["Enter", " "].includes(d3.event.key)) {
                d3.event.preventDefault();
                showSite(s);
                detail.querySelector("a").focus();
            }
        });
    describeMarks(markers, s => `${s.name}, ${s.river}`);
}

function drawRecords() {
    if (!data) return;
    const term = byId("search").value.trim().toLowerCase();
    const rows = data.records.map(r => [
        r.site, r.survey, r.date, r.method,
        r.species_name || (r.zero ? "No fish recorded" : "Unrecorded"),
        r.exact, r.abundance, r.measured
    ]).filter(r => r.join(" ").toLowerCase().includes(term));
    byId("record-total").textContent = `Showing ${rows.length} of ${data.records.length} records.`;
    table("records", ["Site", "Survey ID", "Date", "Method", "Species", "Exact catch", "Abundance", "Measured fish"], rows);
}

function render() {
    const {records, lengths, sites} = data;
    const counts = {
        sites: sites.length, surveys: new Set(records.map(r => r.survey)).size,
        species: new Set(records.map(r => r.species).filter(id => id !== null)).size,
        lengths: lengths.length
    };
    Object.entries(counts).forEach(([id, value]) => byId("metric-" + id).textContent = value);
    const measured = new Set(lengths.map(d => d.catch));
    const choices = new Map(records.filter(r => measured.has(r.id))
        .map(r => [r.species, r.species_name]));
    const selector = byId("length-species");
    const previous = Number(selector.value);
    selector.replaceChildren(...[...choices].sort((a, b) => a[1].localeCompare(b[1]))
        .map(([id, name]) => new Option(name, id)));
    selector.disabled = !choices.size;
    if (!choices.size) selector.add(new Option("No measured species", ""));
    if (choices.has(previous)) selector.value = previous;
    drawCatches(records);
    drawLengths();
    drawMap(sites);
    drawRecords();
}

async function load(params, updateUrl = true) {
    currentRequest?.abort();
    const controller = new AbortController();
    currentRequest = controller;
    byId("status").textContent = "Loading survey records…";
    byId("results").hidden = true;
    try {
        if (params.get("start") && params.get("end") && params.get("start") > params.get("end")) {
            throw new Error("Start date must be on or before end date.");
        }
        let response;
        let offline = false;
        try {
            response = await fetch("/api/records?" + params, {signal: controller.signal});
        } catch (error) {
            if (controller.signal.aborted) return;
            const saved = stored(snapshotKey);
            if (!saved) throw new Error("No saved survey data yet. Open the dashboard while online first.");
            data = filterSnapshot(JSON.parse(saved), params);
            offline = true;
        }
        if (response) {
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.error || "Could not load survey records.");
            if (controller.signal.aborted) return;
            data = payload;
            if (!params.toString()) {
                remember(snapshotKey, JSON.stringify(payload));
            } else if (!stored(snapshotKey)) {
                fetch("/api/records").then(result => {
                    if (!result.ok) throw new Error("Snapshot unavailable.");
                    return result.json();
                }).then(snapshot => remember(snapshotKey, JSON.stringify(snapshot))).catch(() => {});
            }
        }
        applied = params;
        render();
        showOfflineState(offline);
        byId("export").href = "/download?" + applied;
        byId("results").hidden = false;
        byId("status").textContent = data.records.length ? "" : "No survey records match these filters.";
        remember(storageKey, params.toString());
        if (updateUrl) {
            const url = "/dashboard" + (params.toString() ? "?" + params : "");
            if (location.pathname + location.search !== url) {
                history.pushState(null, "", url);
            }
        }
    } catch (error) {
        if (!controller.signal.aborted) byId("status").textContent = error.message;
    }
}

function restore(params) {
    filterNames.forEach(name => form.elements[name].value = params.get(name) || "");
}

form.addEventListener("submit", event => {
    event.preventDefault();
    load(new URLSearchParams([...new FormData(form)].filter(([, value]) => value)));
});
byId("reset").addEventListener("click", () => {
    restore(new URLSearchParams());
    byId("search").value = "";
    load(new URLSearchParams());
});
byId("search").addEventListener("input", drawRecords);
byId("length-species").addEventListener("change", drawLengths);
byId("save-chart").addEventListener("click", () => {
    const svg = byId("lengths").querySelector("svg").cloneNode(true);
    const species = byId("length-species").selectedOptions[0].textContent;
    const title = document.createElementNS(svg.namespaceURI, "title");
    title.textContent = species + " — fork-length distribution";
    svg.prepend(title);
    svg.setAttribute("font-family", "sans-serif");
    const file = new Blob([new XMLSerializer().serializeToString(svg)], {type: "image/svg+xml"});
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "fish-length-distribution.svg";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
});
window.addEventListener("popstate", () => {
    const params = new URLSearchParams(location.search);
    restore(params);
    load(params, false);
});
let initial = location.search;
if (!initial) {
    initial = stored(storageKey) || "";
}
const params = new URLSearchParams(initial);
restore(params);
load(params);
