/* The fine map (a region with a presence model; Girona, John, 19 December 2026; Catalonia): the model's probability of
   presence for each square of the area (Girona 100 m, Catalonia 200 m: spatial.json's map of the year), drawn as an
   image over the background map (data/map_<side>m_<year>.png), under the municipalities' outlines; grey where the tiger
   mosquito is not recorded in a municipality in that year. A year menu shows each year of the model (John, 23 December
   2026: every year since 2018, as Barcelona's street level), on one colour scale. A slider on the map makes the drawing more or less transparent; a municipality under the pointer
   shows its own value. A click (or tap) on a municipality shows it below the map, as Barcelona's street level shows a
   400 m cell (John, 20 December 2026: the click opened the municipalities page instead): its value over its built-up
   areas with its 90% interval and its rank, its reports, how the tiger mosquito is recorded there, and where it stands
   among the others (regions.js, shared with the municipalities page). Where the municipalities have daily series of
   their own (settings cells: municipalities; Girona, John, 21 December 2026: "the 2026 nowcast time series when you click
   on municipalities or on the 100m map cells"), the click also shows the place's expected catch day by day: the series of
   its weather cell (data/series_cells_<year>.csv), whose square is outlined on the map, beside the province's; a place
   whose cell has no built-up area takes the nearest cell that has one. The chosen municipality, the cell and the
   transparency are kept in the address (#muni=170792&cell=p493cc6bb37e8&t=percent&year=2025). The cell's days are
   shown for the years that have them. An area far from the rest (Spain's Canary Islands, John, 28 December 2026: its
   squares in an image of their own, the map's insets) is drawn again in an inset (regions.js P.insets); a click there
   moves the main map to the municipality. */
(function () {
  "use strict";
  const P = window.Portal, t = P.t;
  P.frame("map100.html", "map100.title");

  P.json("data/spatial.json")
    .then((info) => {
      const entries = P.spatialYears(info);
      const years = entries.map((e) => e.year);
      let year = +P.getState().year;
      if (!years.includes(year)) year = years[years.length - 1];
      P.yearMenu(years, year, { muni: null, cell: null });
      const entry = entries.find((e) => e.year === year);
      return Promise.all([P.muniCsv(entry.municipalities.file), P.json("data/geo/municipalities.geojson")])
        .then(([rows, geo]) => draw(info, entry, rows, geo));
    })
    .catch(P.fail);

  // the weather cells' days and the province's in the year shown, where the region has them for that year; without
  // them a click shows the municipality alone
  function loadCells(year) {
    if (!P.REGION.muni_series) return Promise.resolve(null);
    return P.json("data/cells.json").then((ci) => {
      const years = [].concat(ci.years || []);
      if (!years.includes(year)) return null;
      const inYear = (r) => r.date.getUTCFullYear() === year;
      return Promise.all([P.json("data/geo/cells.geojson"), P.csv(`data/series_cells_${year}.csv`),
                          P.csv("data/provisional_cells.csv").catch(() => []),
                          P.csv("data/series_citywide.csv"), P.csv("data/provisional_citywide.csv").catch(() => [])])
        .then(([geo, rows, prov, city, provCity]) => ({ m: ci.measure || "smart_trap_catch", year, geo, rows, prov: prov.filter(inYear),
                                                        city: city.filter(inYear), provCity: provCity.filter(inYear) }));
    }).catch((err) => { console.error(err); return null; });
  }

  function draw(info, entry, rows, geo) {
    const $ = (id) => document.getElementById(id);
    const m100 = entry.map;
    const year = entry.year;
    const byId = new Map(rows.map((r) => [r.muni, r]));
    const inRange = rows.filter((r) => r.in_range);
    const rank = P.muniRanks(inRange, "built");
    const stripTop = P.muniTop(info, "built", inRange);     // as on the municipalities page
    const words = { res: m100.resolution_m || 100, year, fitted: P.fmtDay(info.fitted), first: P.fmtDay(entry.first_day), last: P.fmtDay(entry.last_day),
                    reports_to: P.fmtDay(info.reports_to), n: inRange.length, all: rows.length };
    $("map-title").textContent = t("map100.title", words);
    document.title = t("map100.title", words) + " · " + t("site.name");
    $("status").innerHTML = t("spatial.status_html", words);
    document.querySelectorAll("[data-i18n-html='spatial.what_html']").forEach((el) => { el.innerHTML = t("spatial.what_html", words); });

    const map = P.baseMap("map", { minZoom: P.REGION.min_zoom || 7 });   // all of Catalonia fits a phone at 7; Spain needs 5
    map.createPane("fine");
    map.getPane("fine").style.zIndex = 350;                     // under the outlines
    const ALPHA = 0.8;
    const tIn = P.getState().t;
    let alpha = tIn != null && tIn !== "" && isFinite(+tIn) ? 1 - Math.min(100, Math.max(0, +tIn)) / 100 : ALPHA;
    const image = L.imageOverlay(P.dataUrl(m100.file), m100.bounds, { pane: "fine", opacity: alpha, className: "map-20m", interactive: false })
      .addTo(map);
    // the insets (an area far from the rest): their own images, on the main map too, where the reader may pan
    const insets = P.insets(map, info);
    const insetImages = (m100.insets || []).flatMap((e) => {
      const ins = insets.find((i) => i.id === e.id);
      return [map, ...(ins ? [ins.map] : [])].map((m) => {
        if (!m.getPane("fine")) { m.createPane("fine"); m.getPane("fine").style.zIndex = 350; }
        return L.imageOverlay(P.dataUrl(e.file), e.bounds, { pane: "fine", opacity: alpha, className: "map-20m", interactive: false }).addTo(m);
      });
    });
    // the municipalities: their outlines, grey where the tiger mosquito is not recorded; under the pointer, its value
    const NONE = { fillColor: "#bdbdbd", fillOpacity: 0.45 };
    const style = (f) => {
      const r = byId.get(f.properties.muni);
      return { color: P.INK2, weight: 0.6, opacity: 0.6, fill: true, ...(r && r.in_range ? { fillOpacity: 0 } : NONE) };
    };
    const [cMean, cLo, cHi] = P.partCols("built");
    const valueLine = (r) => `${t("map100.tip.muni")}: ${P.fmtIndex(r[cMean])} (${t("w.interval")}: ` +
      t("w.range", { lo: P.fmtIndex(r[cLo]), hi: P.fmtIndex(r[cHi]) }) + ")";
    const tipHtml = (m) => {
      const r = byId.get(m);
      if (!r) return "";
      const head = `<strong>${r.name}</strong> (${r.comarca})`;
      return head + "<br>" + (r.in_range ? valueLine(r) : t("muni.none")) + `<br><span class="sub">${t("map100.tip.click")}</span>`;
    };
    const outlines = L.geoJSON(geo, {
      style,
      onEachFeature: (f, l) => {
        l.bindTooltip(() => tipHtml(f.properties.muni), { sticky: true });
        l.on("mouseover", () => l.setStyle({ weight: 2, color: P.INK, opacity: 1 }));
        l.on("mouseout", () => outlines.resetStyle(l));
        l.on("click", (e) => { l.closeTooltip(); cellsReady.then(() => choose(f.properties.muni, e.latlng)); });
      },
    }).addTo(map);
    // in an inset: the outlines without tooltips (its edges would cut them); they come and go with the main map's
    const insetOutlines = insets.map((ins) => {
      const lay = L.geoJSON({ type: "FeatureCollection", features: geo.features.filter(ins.has) }, {
        style,
        onEachFeature: (f, l) => {
          l.on("mouseover", () => l.setStyle({ weight: 2, color: P.INK, opacity: 1 }));
          l.on("mouseout", () => lay.resetStyle(l));
          l.on("click", () => cellsReady.then(() => {
            const b = l.getBounds();
            map.fitBounds(b, { maxZoom: 10, padding: [40, 40] });
            choose(f.properties.muni, b.getCenter());
          }));
        },
      }).addTo(ins.map);
      return [ins.map, lay];
    });
    map.on("overlayadd overlayremove", (e) => {
      if (e.layer === outlines) insetOutlines.forEach(([m, l]) => (e.type === "overlayadd" ? l.addTo(m) : m.removeLayer(l)));
    });
    const layers = L.control.layers(null, { [t("map100.outlines")]: outlines }, { collapsed: false, position: "topright" }).addTo(map);
    const box = L.DomUtil.create("div", "map-transparency", layers.getContainer().querySelector(".leaflet-control-layers-list"));
    box.innerHTML = `<label for="map-transparency">${t("map.transparency")}</label>` +
      `<input id="map-transparency" type="range" min="0" max="100" step="5" value="${Math.round(100 * (1 - alpha))}">`;
    const range = box.querySelector("input");
    range.addEventListener("input", () => { alpha = 1 - range.value / 100; [image, ...insetImages].forEach((i) => i.setOpacity(alpha)); });
    range.addEventListener("change", () => P.setState({ t: +range.value === Math.round(100 * (1 - ALPHA)) ? null : range.value }));
    L.DomEvent.disableClickPropagation(box);
    map.fitBounds(P.mainBounds(info, image.getBounds()), { padding: [4, 4] });
    const legend = L.control({ position: "bottomright" });
    legend.onAdd = () => {
      const d = L.DomUtil.create("div", "map-legend");
      d.append(P.indexLegend(m100.top, t("map100.legend"), 220));
      const keys = document.createElement("div");
      keys.className = "legend-keys";
      keys.innerHTML = `<span><span class="swatch none"></span>${t("legend.none")}</span>`;
      d.append(keys);
      return d;
    };
    legend.addTo(map);
    $("note").innerHTML = t("map100.note_html", { ...words, top: P.fmtIndex(m100.top), href: P.dataUrl(m100.geotiff),
                                                  size: P.fmtNum(m100.geotiff_bytes / 1e6, 1) });

    // ---- the chosen municipality: outlined on the map, a popup where it was clicked, its panel below the map; and the
    // place's weather cell (its square outlined dashed), its days below the panel ----
    let chosen = null, outline = [], cell = null, cellOutline = null, cells = null;
    const cellsReady = loadCells(year).then((c) => { cells = c && prepCells(c); return cells; });
    const popupHtml = (r) => `<strong>${r.name}</strong> (${r.comarca})<br>` +
      (r.in_range ? valueLine(r) + "<br>" + t("map100.popup.rank", { rank: rank.get(r.muni), n: inRange.length }) : t("muni.none")) +
      // the newest day's expected catch, where the place's own cell has an estimate
      (cells && cell && cell.inside ? "<br>" + cellNewest(cell) : "") +
      `<br><button type="button" class="link-button" data-go="place">${t("map100.popup.more")}</button>`;
    map.on("popupopen", (e) => {
      const b = e.popup.getElement() && e.popup.getElement().querySelector("[data-go]");
      if (b) b.addEventListener("click", () => $("place").scrollIntoView({ behavior: "smooth", block: "start" }));
    });
    function choose(m, latlng, cellId) {
      const r = byId.get(m);
      const f = geo.features.find((g) => g.properties.muni === m);
      if (!r || !f) return;
      chosen = r;
      // its outline on the main map and on the inset that holds it
      outline.forEach(([om, l]) => om.removeLayer(l));
      outline = [map, ...insets.filter((i) => i.has(f)).map((i) => i.map)].map((om) =>
        [om, L.geoJSON(f, { interactive: false, style: { fill: false, color: P.INK, weight: 2.5, opacity: 1 } }).addTo(om)]);
      if (cells) chooseCell(latlng ? nearestCell(latlng) : cells.props.has(cellId) ? { cell: cellId, inside: true } : null);
      P.setState({ muni: m, cell: cell ? cell.cell : null });
      drawPlace();
      // the map moves so that the popup stays below the box of layers in the top corner (on a phone it would open
      // under it)
      const top = layers.getContainer().offsetHeight + 16;
      if (latlng) L.popup({ maxWidth: 280, autoPanPaddingTopLeft: L.point(10, top) }).setLatLng(latlng).setContent(popupHtml(r)).openOn(map);
    }
    function drawPlace() {
      if (!chosen) return;
      const r = chosen;
      $("place-title").textContent = `${r.name} (${r.comarca})`;
      $("place-panel").innerHTML = P.muniPanelHtml(r, { part: "built", rank, n: inRange.length, year });
      P.muniStrip({ title: $("strip-title"), sub: $("strip-sub"), chart: $("strip") }, r, inRange, "built", stripTop);
      $("place-note").innerHTML = t("map100.place.note_html", { href: `municipalities.html#muni=${r.muni}&year=${year}` });
      drawCell();
      $("place").hidden = false;
      $("place-hint").hidden = true;
    }

    // ---- the weather cells: the place's cell, its newest day for the popup, its days against the province's ----
    function prepCells(c) {
      const all = c.rows.concat(c.prov);
      const provDays = new Set(c.prov.map((r) => +r.date));
      return { ...c, provDays, byCell: d3.group(c.rows, (r) => r.cell), provByCell: d3.group(c.prov, (r) => r.cell),
               props: new Map(c.geo.features.map((f) => [f.properties.cell, f])),
               cityByDay: new Map(c.city.concat(c.provCity).map((r) => [+r.date, r])),
               newest: d3.max(all, (r) => r.date) };
    }
    // the cell whose square holds the place (the squares are 0.1° across, centred on the grid points), else the nearest
    function nearestCell(ll) {
      let best = null, bd = Infinity;
      for (const [id, f] of cells.props) {
        const dy = ll.lat - f.properties.latitude, dx = ll.lng - f.properties.longitude;
        const d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = { cell: id, inside: Math.abs(dy) <= 0.0501 && Math.abs(dx) <= 0.0501 }; }
      }
      return best;
    }
    function chooseCell(c) {
      cell = c;
      if (cellOutline) { map.removeLayer(cellOutline); cellOutline = null; }
      if (!c) return;
      cellOutline = L.geoJSON(cells.props.get(c.cell), { interactive: false,
        style: { fill: false, color: P.COLOR[cells.m], weight: 2, opacity: 0.9, dashArray: "6,4" } }).addTo(map);
    }
    function cellNewest(c) {
      const x = (cells.byCell.get(c.cell) || []).concat(cells.provByCell.get(c.cell) || []).find((r) => +r.date === +cells.newest);
      if (!x) return "";
      const day = cells.provDays.has(+x.date) ? t("cells.day.prov", { day: P.fmtDay(x.date) }) : P.fmtDay(x.date);
      return t("map100.popup.catch", { day, value: P.fmtValue(cells.m)(x[cells.m + "_mean"]) });
    }
    function drawCell() {
      const box = $("cell-block");
      if (!cells || !cell) { box.hidden = true; return; }
      box.hidden = false;
      const m = cells.m, fv = P.fmtValue(m);
      $("cell-title").textContent = t("map100.cell.title", { year: cells.year });
      $("cell-sub").textContent = t(cell.inside ? "map100.cell.sub" : "map100.cell.sub.nearest") +
        (cells.prov.length ? " " + t("chart.sub.provisional") : "");
      $("cell-legend").innerHTML =
        `<span class="key"><span class="line" style="border-color:${P.COLOR[m]}"></span>${t("map100.cell.this")}</span>` +
        `<span class="key"><span class="line" style="border-color:#8c8c8c"></span>${t("w.city")}</span>`;
      P.seriesChart($("cell-chart"), {
        rows: P.pick(cells.byCell.get(cell.cell) || [], m), prov: P.pick(cells.provByCell.get(cell.cell) || [], m), measure: m,
        ref: P.pick(cells.city, m), refProv: P.pick(cells.provCity, m), height: 220,
        tip: (d) => P.tipText(m, d, `${t("w.city")}: ${fv((cells.cityByDay.get(+d.date) || {})[m + "_mean"])}`),
      });
    }
    P.onResize(() => { if (chosen) drawPlace(); });
    // a municipality in the address (#muni=…, and its cell: &cell=…) is chosen again, without its popup
    const st = P.getState();
    cellsReady.then(() => { if (st.muni && byId.has(st.muni)) choose(st.muni, null, st.cell); });
  }
})();
