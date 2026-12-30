/* The municipalities page of a region whose municipalities have daily series of their own (settings cells:
   municipalities; Girona: John, 21 December 2026, "I definitely want the Girona site to look analogous to the Barcelona
   one"): Barcelona's neighbourhoods page (portal/assets/barris.js) for the municipalities, with the presence model's
   probability of presence as the second measure.
   - The expected catch, day by day (R/region_cells.R, region_muni_series_files()): the municipalities on a chosen day on
     the map, one municipality's days beside the province's, every municipality by day, and the chosen day as a table.
     The slider also runs over the provisional days, from the morning's weather forecast.
   - The probability of presence (the year's, from Mosquito Alert's reports; the page it replaces, municipalities.js;
     called its index until 23 December 2026): the map over the
     built-up areas or the whole of each municipality, the municipality's panel and where it stands among the others
     (regions.js, shared with the 100 m map), the municipalities from highest to lowest, and the robustness checks.
   The chosen municipality's days and its probability of presence are shown with either measure, as Barcelona's page
   shows both of a neighbourhood's. The year menu has the years of both (John, 23 December 2026: the model's years since
   2018, as Barcelona's street level): a year without daily estimates shows the probability of presence alone. The
   choices are kept in the address (#muni=170792&day=2026-12-20&measure=index&part=all&year=2025). */
(function () {
  "use strict";
  const P = window.Portal, t = P.t;
  P.frame("municipalities.html", "muni.title");
  const M = (P.REGION.measures || [])[0] || "smart_trap_catch";

  Promise.all([P.json("data/latest.json"), P.json("data/spatial.json")])
    .then(([latest, info]) => {
      P.status(document.getElementById("status"), latest);
      const entries = P.spatialYears(info);
      const dayYears = [].concat(latest.years || []);
      const years = Array.from(new Set(dayYears.concat(entries.map((e) => e.year)))).sort(d3.ascending);
      let year = +P.getState().year;
      if (!years.includes(year)) year = years[years.length - 1];
      P.yearMenu(years, year, { day: null });
      // the year's probability of presence: its own, else the newest (a year of daily estimates the model has not reached)
      const entry = entries.find((e) => e.year === year) || entries[entries.length - 1];
      const daily = dayYears.includes(year);
      // The provisional days are optional: without their files the series end with the last day issued.
      const inYear = (r) => r.date.getUTCFullYear() === year;
      // with the newest year of daily estimates, also those past its 31 December: in the first days of January the new
      // year has none of its own
      const provOf = (r) => inYear(r) || (year === d3.max(dayYears) && r.date.getUTCFullYear() > year);
      const some = (p) => (daily ? p() : Promise.resolve([]));
      return Promise.all([some(() => P.csv(`data/series_municipalities_${year}.csv`)), some(() => P.csv("data/series_citywide.csv")),
                          some(() => P.csv("data/provisional_municipalities.csv").catch(() => [])),
                          some(() => P.csv("data/provisional_citywide.csv").catch(() => [])),
                          P.muniCsv(entry.municipalities.file), P.json("data/geo/municipalities.geojson")])
        .then(([rows, city, provRows, provCity, munis, geo]) =>
          init(year, daily, rows, city.filter(inYear), provRows.filter(provOf), provCity.filter(provOf), info, entry, munis, geo));
    })
    .catch(P.fail);

  function init(year, daily, rows, city, provRows, provCity, info, entry, munis, geo) {
    const $ = (id) => document.getElementById(id);
    const byId = new Map(munis.map((r) => [r.muni, r]));
    const inRange = munis.filter((r) => r.in_range);
    const nameOf = (m) => (byId.get(m) || {}).name || m;
    const comarcaOf = (m) => (byId.get(m) || {}).comarca || "";
    // the municipalities by comarca, then by name: the list and the rows of the heatmap
    const order = munis.slice().sort((a, b) => a.comarca.localeCompare(b.comarca, P.locale) || a.name.localeCompare(b.name, P.locale))
      .map((r) => r.muni);
    // the days: the year's, then the provisional days
    const provDays = new Set(provRows.map((r) => +r.date));
    const all = rows.concat(provRows);
    const days = Array.from(new Set(all.map((r) => +r.date))).sort(d3.ascending).map((x) => new Date(x));
    const key = (m, d) => m + "|" + +d;
    const at = new Map(all.map((r) => [key(r.muni, r.date), r]));
    const byMuni = d3.group(rows, (r) => r.muni), provByMuni = d3.group(provRows, (r) => r.muni);
    const cityByDay = new Map(city.concat(provCity).map((r) => [+r.date, r]));
    // one colour scale for the whole year, as Barcelona's neighbourhoods: a colour means the same on every day
    const topCatch = P.niceTop(all.map((r) => r[M + "_mean"]));
    const topIndex = { built: P.muniTop(info, "built", inRange), all: P.muniTop(info, "all", inRange) };     // shared by the years
    const fc = P.fmtValue(M);
    const dayText = (d) => (provDays.has(+d) ? t("cells.day.prov", { day: P.fmtDay(d) }) : P.fmtDay(d));
    // the status map's date: the year's, else the newest year's (the note says from which year it counts)
    const statusDate = (entry.known_range && entry.known_range.status_date) || (info.known_range && info.known_range.status_date);
    const words = { year: entry.year, fitted: P.fmtDay(info.fitted), first: P.fmtDay(entry.first_day), last: P.fmtDay(entry.last_day),
                    reports_to: P.fmtDay(info.reports_to), status_date: statusDate ? P.fmtDay(statusDate) : "–",
                    n: inRange.length, all: munis.length };
    document.querySelectorAll("[data-i18n-html='spatial.what_html']").forEach((el) => { el.innerHTML = t("spatial.what_html", words); });

    // ---- the reader's choices ----
    const st = P.getState();
    // a year without daily estimates: the probability of presence alone
    let measure = !daily || st.measure === "index" ? "index" : "catch";
    let part = st.part === "all" ? "all" : "built";
    let di = days.length - 1;
    if (st.day) { const i = days.findIndex((d) => P.iso(d) === st.day); if (i >= 0) di = i; }
    const highest = () => {
      if (measure === "index") { const [c] = P.partCols(part); const r = d3.greatest(inRange, (x) => x[c]); return r && r.muni; }
      const r = d3.greatest(all.filter((x) => +x.date === +days[di]), (x) => x[M + "_mean"]);
      return r && r.muni;
    };
    let chosen = byId.has(st.muni) ? st.muni : highest() || order[0];
    let rank = P.muniRanks(inRange, part);
    const remember = () => P.setState({ muni: chosen, day: daily ? P.iso(days[di]) : null,
                                        measure: measure === "index" && daily ? "index" : null, part: part === "built" ? null : part });
    if (!daily) $("measure").closest(".control").hidden = true;

    // ---- controls ----
    const slider = $("day");
    slider.max = String(days.length - 1);
    slider.value = String(di);
    slider.addEventListener("input", () => { di = +slider.value; onDay(false); });
    slider.addEventListener("change", () => { di = +slider.value; onDay(true); });
    const mButtons = document.querySelectorAll("#measure button");
    mButtons.forEach((b) => b.addEventListener("click", () => { if (b.dataset.m !== measure) { measure = b.dataset.m; onMeasure(); } }));
    const pButtons = document.querySelectorAll("#part button");
    pButtons.forEach((b) => b.addEventListener("click", () => { if (b.dataset.p !== part) { part = b.dataset.p; onPart(); } }));
    const select = $("muni");
    select.innerHTML = d3.groups(order, comarcaOf).map(([c, ms]) => `<optgroup label="${c}">` +
      ms.map((m) => `<option value="${m}">${nameOf(m)}</option>`).join("") + "</optgroup>").join("");
    select.value = chosen;
    select.addEventListener("change", () => choose(select.value, true));

    // ---- map: the expected catch on the chosen day, or the index (grey where the tiger mosquito is not recorded) ----
    const map = P.baseMap("map", { minZoom: P.REGION.min_zoom || 7 });   // all of Catalonia fits a phone at 7; Spain needs 5
    const NONE = "#e9e9e9";
    let color = null;
    const setColor = () => { color = measure === "index" ? P.indexColor(topIndex[part]) : P.colorFn(M, topCatch); };
    setColor();
    const style = (f) => {
      const m = f.properties.muni;
      if (measure === "index") {
        const r = byId.get(m);
        return { fillColor: r && r.in_range ? color(r[P.partCols(part)[0]]) : NONE, fillOpacity: 0.85, color: "#ffffff", weight: 0.6 };
      }
      const x = at.get(key(m, days[di]));
      return { fillColor: color(x ? x[M + "_mean"] : null), fillOpacity: 0.85, color: "#ffffff", weight: 0.6 };
    };
    const tipHtml = (m) => {
      const head = `<strong>${nameOf(m)}</strong> (${comarcaOf(m)})`;
      if (measure === "index") {
        const r = byId.get(m);
        if (!r || !r.in_range) return head + "<br>" + t("muni.none");
        const [c, lo, hi] = P.partCols(part);
        return head + `<br>${t("w.index")}: ${P.fmtIndex(r[c])}<br>${t("w.interval")}: ` +
          t("w.range", { lo: P.fmtIndex(r[lo]), hi: P.fmtIndex(r[hi]) });
      }
      const x = at.get(key(m, days[di]));
      if (!x) return head + "<br>" + t("cells.tip.none");
      return head + `<br>${dayText(days[di])}<br>${t("m." + M + ".short")}: ${fc(x[M + "_mean"])}<br>${t("w.interval")}: ` +
        t("w.range", { lo: fc(x[M + "_q05"]), hi: fc(x[M + "_q95"]) });
    };
    const layer = L.geoJSON(geo, {
      style,
      onEachFeature: (f, l) => {
        l.bindTooltip(() => tipHtml(f.properties.muni), { sticky: true });
        l.on("click", () => choose(f.properties.muni, false));
        l.on("mouseover", () => l.setStyle({ weight: 2.5, color: P.INK }));
        l.on("mouseout", () => layer.resetStyle(l));
      },
    }).addTo(map);
    // the chosen municipality's outline over the colours
    let outline = null;
    const drawOutline = () => {
      if (outline) map.removeLayer(outline);
      const f = geo.features.find((g) => g.properties.muni === chosen);
      outline = f ? L.geoJSON(f, { interactive: false, style: { fill: false, color: P.INK, weight: 2.5 } }).addTo(map) : null;
    };
    drawOutline();
    map.fitBounds(layer.getBounds(), { padding: [4, 4] });
    const legend = L.control({ position: "bottomright" });
    legend.onAdd = () => L.DomUtil.create("div", "map-legend");
    legend.addTo(map);
    const drawLegend = () => {
      const box = legend.getContainer();
      if (measure !== "index") { box.replaceChildren(P.legend(M, topCatch, t("m." + M), 220)); return; }
      box.replaceChildren(P.indexLegend(topIndex[part], t("w.index"), 220));     // the part is in the title
      const keys = document.createElement("div");
      keys.className = "legend-keys";
      keys.innerHTML = `<span><span class="swatch none"></span>${t("legend.none")}</span>`;
      box.append(keys);
    };

    // ---- the chosen municipality: its days beside the province's, then its index (regions.js) ----
    function drawSeries() {
      $("place-title").textContent = `${nameOf(chosen)} (${comarcaOf(chosen)})`;
      ["series-title", "series-sub", "series-legend", "chart-muni"].forEach((id) => { $(id).hidden = !daily; });
      if (!daily) return;
      $("series-title").textContent = t("muni.series.title", { year });
      $("series-sub").textContent = t("muni.series.sub") + (provRows.length ? " " + t("chart.sub.provisional") : "");
      $("series-legend").innerHTML =
        `<span class="key"><span class="line" style="border-color:${P.COLOR[M]}"></span>${nameOf(chosen)}</span>` +
        `<span class="key"><span class="line" style="border-color:#8c8c8c"></span>${t("w.city")}</span>`;
      P.seriesChart($("chart-muni"), {
        rows: P.pick(byMuni.get(chosen) || [], M), prov: P.pick(provByMuni.get(chosen) || [], M), measure: M,
        ref: P.pick(city, M), refProv: P.pick(provCity, M), day: days[di], height: 220,
        tip: (d) => P.tipText(M, d, `${t("w.city")}: ${fc((cityByDay.get(+d.date) || {})[M + "_mean"])}`),
      });
    }
    function drawPlace() {
      const r = byId.get(chosen);
      $("index-title").textContent = t("muni.index.title", { year: entry.year });
      $("index-status").innerHTML = t("spatial.status_html", words);
      if (!r) { $("place-panel").innerHTML = ""; return; }
      $("place-panel").innerHTML = P.muniPanelHtml(r, { part, rank, n: inRange.length, year: entry.year });
      P.muniStrip({ title: $("strip-title"), sub: $("strip-sub"), chart: $("strip") }, r, inRange, part, topIndex[part]);
    }

    // ---- the municipalities of the chosen one's comarca by day (the expected catch), as Barcelona's neighbourhoods by
    // day: one row each, by name. A comarca keeps the rows few enough to name, in a province (Girona, 221
    // municipalities) as in Catalonia (947; John, 21 December 2026: the portals should work the same). ----
    function drawHeat() {
      $("heat-block").hidden = !daily;
      if (!daily) return;
      const el = $("heat");
      const width = Math.max(320, Math.floor(el.clientWidth || 900));
      const narrow = width < 640;
      const comarca = comarcaOf(chosen);
      const shown = order.filter((m) => comarcaOf(m) === comarca && byMuni.has(m));
      const names = shown.map(nameOf);
      const inBlock = new Set(shown);
      const hrows = rows.filter((r) => inBlock.has(r.muni));
      $("heat-title").textContent = t("muni.heat.title", { measure: t("m." + M), year, comarca });
      $("heat-sub").textContent = t("muni.heat.sub", { max: P.fmtTop(M, topCatch), comarca, n: shown.length });
      $("heat-legend").replaceChildren(P.legend(M, topCatch, t("m." + M), 260));
      const next = (d) => d3.utcDay.offset(d.date, 1);
      const chart = Plot.plot({
        width, height: shown.length * 10 + 36, marginLeft: narrow ? 110 : 170, marginRight: 8, marginTop: 6, marginBottom: 26,
        style: { fontFamily: "inherit", fontSize: "10px", color: P.INK2 },
        x: { type: "utc", label: null, ticks: d3.utcMonth.every(width < 700 ? 2 : 1), tickFormat: P.fmtMonth },
        y: { domain: names, label: null, tickSize: 0, tickFormat: (n) => (narrow && n.length > 18 ? n.slice(0, 17) + "…" : n) },
        color: P.plotColor(M, topCatch, t("m." + M)),
        marks: [
          Plot.barX(hrows, { x1: "date", x2: next, y: (d) => nameOf(d.muni), fill: (d) => d[M + "_mean"], inset: 0 }),
          Plot.ruleX([days[di]].filter((d) => !provDays.has(+d)), { stroke: P.INK, strokeWidth: 1 }),
          // the chosen municipality's row, outlined
          Plot.barX(byMuni.has(chosen) ? [chosen] : [], { x1: () => days[0], x2: () => next({ date: d3.max(rows, (r) => r.date) }),
                                                         y: nameOf, fill: "none", stroke: P.INK, strokeWidth: 1.5, inset: 0 }),
          Plot.tip(hrows, Plot.pointer({
            x: (d) => d3.utcHour.offset(d.date, 12), y: (d) => nameOf(d.muni), fontSize: 12, lineHeight: 1.3,
            title: (d) => t("tip.muni", { name: nameOf(d.muni), comarca: comarcaOf(d.muni), date: P.fmtDay(d.date),
                                          measure: t("m." + M), value: fc(d[M + "_mean"]), lo: fc(d[M + "_q05"]), hi: fc(d[M + "_q95"]) }),
          })),
        ],
      });
      chart.addEventListener("click", () => {
        const d = chart.value;
        if (!d) return;
        const i = days.findIndex((x) => +x === +d.date);
        if (i >= 0) { di = i; slider.value = String(i); }
        titles();
        layer.setStyle(style);
        choose(d.muni, false);      // the series, the panel, the table and the heatmap
      });
      el.replaceChildren(chart);
    }

    // ---- the table: the chosen day, highest first; or the index, highest first, with those not recorded below ----
    function drawTable() {
      const table = $("table");
      if (measure !== "index") {
        const rs = order.map((m) => at.get(key(m, days[di]))).filter(Boolean)
          .sort((a, b) => d3.descending(a[M + "_mean"], b[M + "_mean"]));
        $("table-title").textContent = t("muni.day.table.title", { date: dayText(days[di]) });
        $("table-sub").textContent = t("muni.day.table.sub");
        $("table-sub").hidden = !$("table-sub").textContent;
        const head = `<thead><tr><th class="num">${t("w.rank")}</th><th>${t("w.municipality")}</th><th>${t("w.comarca")}</th>` +
          `<th class="num">${t("m." + M + ".short")}</th><th class="num">${t("w.interval")}</th></tr></thead>`;
        const body = rs.map((r, i) =>
          `<tr data-m="${r.muni}"${r.muni === chosen ? ' class="selected"' : ""}><td class="num">${i + 1}</td><td>${nameOf(r.muni)}</td>` +
          `<td>${comarcaOf(r.muni)}</td><td class="num">${fc(r[M + "_mean"])}</td>` +
          `<td class="num">${t("w.range", { lo: fc(r[M + "_q05"]), hi: fc(r[M + "_q95"]) })}</td></tr>`).join("");
        table.innerHTML = head + "<tbody>" + body + "</tbody>";
        $("out-list").hidden = true;
      } else {
        const [c, lo, hi] = P.partCols(part);
        const xmax = d3.max(inRange, (r) => r[hi]) || 1;
        const bar = (r) => {
          const x = (v) => (100 * v) / xmax;
          return `<svg class="bar" width="104" height="12" viewBox="-2 0 104 12" aria-hidden="true">` +
            `<line x1="0" x2="100" y1="6" y2="6" stroke="#e6e6e6"></line>` +
            `<line x1="${x(r[lo]).toFixed(1)}" x2="${x(r[hi]).toFixed(1)}" y1="6" y2="6" stroke="${P.COLOR.presence}" stroke-opacity="0.5" stroke-width="4"></line>` +
            `<circle cx="${x(r[c]).toFixed(1)}" cy="6" r="3" fill="${P.COLOR.presence}"></circle></svg>`;
        };
        const rs = inRange.slice().sort((a, b) => d3.descending(a[c], b[c]));
        $("table-title").textContent = t("muni.table.title", { year: entry.year });
        $("table-sub").textContent = t("muni.table.sub_" + part);
        $("table-sub").hidden = false;
        const head = `<thead><tr><th class="num">${t("w.rank")}</th><th>${t("w.municipality")}</th><th>${t("w.comarca")}</th>` +
          `<th class="num">${t("w.index")}</th><th class="num">${t("w.interval")}</th><th></th><th class="num">${t("w.reports")}</th>` +
          `</tr></thead>`;
        const body = rs.map((r, i) =>
          `<tr data-m="${r.muni}"${r.muni === chosen ? ` class="selected"` : ""}><td class="num">${i + 1}</td><td>${r.name}</td><td>${r.comarca}</td>` +
          `<td class="num">${P.fmtIndex(r[c])}</td><td class="num">${t("w.range", { lo: P.fmtIndex(r[lo]), hi: P.fmtIndex(r[hi]) })}</td>` +
          `<td>${bar(r)}</td><td class="num">${P.fmtNum(r.reports, 0)}</td></tr>`).join("");
        table.innerHTML = head + "<tbody>" + body + "</tbody>";
        const out = munis.filter((r) => !r.in_range).sort((a, b) => a.name.localeCompare(b.name, P.locale));
        $("out-list").innerHTML = `<summary>${t("muni.out.summary", { n: out.length })}</summary><p>` +
          out.map((r) => `<a href="#muni=${r.muni}" data-m="${r.muni}">${r.name}</a>`).join(", ") + "</p>";
        $("out-list").querySelectorAll("a[data-m]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); choose(a.dataset.m, true); }));
        $("out-list").hidden = !out.length;
      }
      table.querySelectorAll("tbody tr").forEach((tr) => tr.addEventListener("click", () => choose(tr.dataset.m, true)));
    }

    // ---- the robustness checks of the probability of presence (as on the page this one replaces) ----
    function drawRobust() {
      const count = (f) => P.fmtNum(inRange.filter(f).length, 0);
      const min = info.municipalities.few_reports;
      let html = t("robust.few_html", { n: P.fmtNum(inRange.length, 0), few: count((r) => r.few_reports), none: count((r) => !r.reports),
                                        few_part: count((r) => r.few_participants), min });
      const rb = entry.robustness;
      if (rb && rb.spearman != null && rb.largest_fall) {
        const solid = rb.spearman_solid != null
          ? t("robust.solid", { spearman: P.fmtNum(rb.spearman_solid, 2), solid: P.fmtNum(rb.solid, 0), min }) : "";
        html += t("robust.check_html", { year: entry.year, presences: P.fmtNum(rb.presences, 0), presences_comparison: P.fmtNum(rb.presences_comparison, 0),
                                         m: P.fmtNum(rb.municipalities, 0), spearman: P.fmtNum(rb.spearman, 2), solid_part: solid,
                                         top: rb.top, top_shared: rb.top_shared, fall_from: rb.largest_fall.from, fall_to: rb.largest_fall.to });
      }
      $("robust-body").innerHTML = html;
    }

    function titles() {
      $("day-label").textContent = daily ? dayText(days[di]) : "";
      $("map-title").textContent = measure === "index" ? t("muni.map.title_" + part, { year: entry.year })
        : t("muni.map.title_catch", { measure: t("m." + M), date: dayText(days[di]) });
      mButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.m === measure)));
      pButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.p === part)));
      // the day is the expected catch's; the part of the municipality, the index's
      $("day-control").hidden = measure === "index";
      $("part-control").hidden = measure !== "index";
      $("catch-note").hidden = measure === "index";
    }
    // a choice from the list or the table moves the map to the municipality
    function choose(m, pan) {
      if (!byId.has(m) && !byMuni.has(m)) return;
      chosen = m;
      select.value = m;
      drawOutline();
      drawSeries();
      drawPlace();
      drawHeat();
      drawTable();
      remember();
      if (pan) {
        const l = layer.getLayers().find((x) => x.feature.properties.muni === m);
        if (l) map.fitBounds(l.getBounds(), { maxZoom: 11, padding: [40, 40] });
        $("place-title").scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }
    // While the slider moves: the map, the labels, the table and the mark on the series; the heatmap when it stops.
    function onDay(full) {
      titles();
      layer.setStyle(style);
      drawTable();
      drawSeries();
      if (full) { drawHeat(); remember(); }
    }
    function onMeasure() {
      setColor();
      titles();
      layer.setStyle(style);
      drawLegend();
      drawTable();
      remember();
    }
    function onPart() {
      setColor();
      rank = P.muniRanks(inRange, part);
      titles();
      layer.setStyle(style);
      drawLegend();
      drawPlace();
      drawTable();
      remember();
    }
    $("catch-note").innerHTML = t("muni.daily.note_html", { year, href: P.dataUrl(`data/series_municipalities_${year}.csv`) });
    $("note").innerHTML = t("muni.note_html", { ...words, csv: P.dataUrl(entry.municipalities.file), csv_name: entry.municipalities.file.split("/").pop(),
                                                geo: P.dataUrl(info.municipalities.geo) });
    titles();
    drawLegend();
    drawSeries();
    drawPlace();
    drawHeat();
    drawTable();
    drawRobust();
    P.onResize(() => { drawSeries(); drawPlace(); drawHeat(); map.invalidateSize(); });
  }
})();
