/* The fine map (a region with a presence model; Girona, John, 19 December 2026; Catalonia): the model's index for each
   square of the area (Girona 100 m, Catalonia 200 m: spatial.json's map_<side>m), drawn as an image over the background
   map (data/map_<side>m_<year>.png), under the
   municipalities' outlines; grey where the tiger mosquito is not recorded in a municipality yet. A slider on the map makes the
   drawing more or less transparent; a municipality under the pointer shows its own value, and a click opens it on the
   municipalities page. The transparency is kept in the address (#t=percent). */
(function () {
  "use strict";
  const P = window.Portal, t = P.t;
  P.frame("map100.html", "map100.title");

  Promise.all([P.json("data/spatial.json"), P.csv("data/municipalities.csv"), P.json("data/geo/municipalities.geojson")])
    .then(([info, rows, geo]) => draw(info, rows, geo))
    .catch(P.fail);

  function draw(info, rows, geo) {
    const $ = (id) => document.getElementById(id);
    const m100 = info[Object.keys(info).find((k) => /^map_\d+m$/.test(k))];
    const byId = new Map(rows.map((r) => [r.muni, r]));
    const words = { res: m100.resolution_m || 100, year: info.year, fitted: P.fmtDay(info.fitted), first: P.fmtDay(info.first_day), last: P.fmtDay(info.last_day),
                    reports_to: P.fmtDay(info.reports_to), n: rows.filter((r) => r.in_range).length, all: rows.length };
    $("map-title").textContent = t("map100.title", words);
    document.title = t("map100.title", words) + " · " + t("site.name");
    $("status").innerHTML = t("spatial.status_html", words);
    document.querySelectorAll("[data-i18n-html='spatial.what_html']").forEach((el) => { el.innerHTML = t("spatial.what_html", words); });

    const map = P.baseMap("map", { minZoom: 7 });   // all of Catalonia fits a phone at 7
    map.createPane("fine");
    map.getPane("fine").style.zIndex = 350;                     // under the outlines
    const ALPHA = 0.8;
    const tIn = P.getState().t;
    let alpha = tIn != null && tIn !== "" && isFinite(+tIn) ? 1 - Math.min(100, Math.max(0, +tIn)) / 100 : ALPHA;
    const image = L.imageOverlay(P.dataUrl(m100.file), m100.bounds, { pane: "fine", opacity: alpha, className: "map-20m", interactive: false })
      .addTo(map);
    // the municipalities: their outlines, grey where the tiger mosquito is not recorded; under the pointer, its value
    const NONE = { fillColor: "#bdbdbd", fillOpacity: 0.45 };
    const style = (f) => {
      const r = byId.get(f.properties.muni);
      return { color: P.INK2, weight: 0.6, opacity: 0.6, fill: true, ...(r && r.in_range ? { fillOpacity: 0 } : NONE) };
    };
    const tipHtml = (m) => {
      const r = byId.get(m);
      if (!r) return "";
      const head = `<strong>${r.name}</strong> (${r.comarca})`;
      if (!r.in_range) return head + "<br>" + t("muni.none");
      return head + `<br>${t("map100.tip.muni")}: ${P.fmtIndex(r.index_mean)} (${t("w.interval")}: ` +
        t("w.range", { lo: P.fmtIndex(r.index_q05), hi: P.fmtIndex(r.index_q95) }) + ")" +
        `<br><span class="sub">${t("map100.tip.click")}</span>`;
    };
    const outlines = L.geoJSON(geo, {
      style,
      onEachFeature: (f, l) => {
        l.bindTooltip(() => tipHtml(f.properties.muni), { sticky: true });
        l.on("mouseover", () => l.setStyle({ weight: 2, color: P.INK, opacity: 1 }));
        l.on("mouseout", () => outlines.resetStyle(l));
        l.on("click", () => { location.href = `municipalities.html#muni=${f.properties.muni}`; });
      },
    }).addTo(map);
    const layers = L.control.layers(null, { [t("map100.outlines")]: outlines }, { collapsed: false, position: "topright" }).addTo(map);
    const box = L.DomUtil.create("div", "map-transparency", layers.getContainer().querySelector(".leaflet-control-layers-list"));
    box.innerHTML = `<label for="map-transparency">${t("map.transparency")}</label>` +
      `<input id="map-transparency" type="range" min="0" max="100" step="5" value="${Math.round(100 * (1 - alpha))}">`;
    const range = box.querySelector("input");
    range.addEventListener("input", () => { alpha = 1 - range.value / 100; image.setOpacity(alpha); });
    range.addEventListener("change", () => P.setState({ t: +range.value === Math.round(100 * (1 - ALPHA)) ? null : range.value }));
    L.DomEvent.disableClickPropagation(box);
    map.fitBounds(image.getBounds(), { padding: [4, 4] });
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
  }
})();
