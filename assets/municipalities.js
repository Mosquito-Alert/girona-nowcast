/* The municipalities page (a region with a presence model; Girona, John, 19 December 2026): the model's index for each
   municipality of the province on a map, over its built-up areas or all of it, with its 90% interval, where it stands
   among the others, and the municipalities from highest to lowest. Every value is shown as it is (John, 19 December
   2026); the robustness checks, below the table, say how many values rest on few reports or on one or two
   participants, and how much the order changes when each participant counts once a week (the model's step 8). The
   choices are kept in the address (#muni=170792&part=all). */
(function () {
  "use strict";
  const P = window.Portal, t = P.t;
  P.frame("municipalities.html", "muni.title");

  Promise.all([P.json("data/spatial.json"), P.csv("data/municipalities.csv"), P.json("data/geo/municipalities.geojson")])
    .then(([info, rows, geo]) => draw(info, rows, geo))
    .catch(P.fail);

  function draw(info, rows, geo) {
    const $ = (id) => document.getElementById(id);
    const byId = new Map(rows.map((r) => [r.muni, r]));
    const inRange = rows.filter((r) => r.in_range);
    const statusDate = info.known_range && info.known_range.status_date;
    const words = { year: info.year, fitted: P.fmtDay(info.fitted), first: P.fmtDay(info.first_day), last: P.fmtDay(info.last_day),
                    reports_to: P.fmtDay(info.reports_to), status_date: statusDate ? P.fmtDay(statusDate) : "–",
                    n: inRange.length, all: rows.length };
    $("status").innerHTML = t("spatial.status_html", words);
    document.querySelectorAll("[data-i18n-html='spatial.what_html']").forEach((el) => { el.innerHTML = t("spatial.what_html", words); });

    // ---- the reader's choices ----
    const st = P.getState();
    let part = st.part === "all" ? "all" : "built";
    const highest = () => { const [m] = P.partCols(part); return d3.greatest(inRange, (r) => r[m]); };
    let chosen = byId.has(st.muni) ? st.muni : (highest() || rows[0]).muni;
    const cols = () => P.partCols(part);
    const val = (r) => (r && r.in_range ? r[cols()[0]] : null);
    const tops = { built: P.niceTop(inRange.map((r) => r.index_mean)), all: P.niceTop(inRange.map((r) => r.index_all_mean)) };
    const remember = () => P.setState({ muni: chosen, part: part === "built" ? null : part });
    // the rank among the municipalities in the range, highest first
    const ranks = () => {
      const [m] = cols();
      const order = inRange.slice().sort((a, b) => d3.descending(a[m], b[m]));
      return new Map(order.map((r, i) => [r.muni, i + 1]));
    };
    let rank = ranks();

    // ---- controls ----
    const buttons = document.querySelectorAll("#part button");
    buttons.forEach((b) => b.addEventListener("click", () => { if (b.dataset.p !== part) { part = b.dataset.p; onPart(); } }));
    const select = $("muni");
    const comarcas = d3.groups(rows.slice().sort((a, b) => d3.ascending(a.comarca, b.comarca) || a.name.localeCompare(b.name, P.locale)),
                               (r) => r.comarca);
    select.innerHTML = comarcas.map(([c, rs]) => `<optgroup label="${c}">` +
      rs.map((r) => `<option value="${r.muni}">${r.name}</option>`).join("") + "</optgroup>").join("");
    select.value = chosen;
    select.addEventListener("change", () => choose(select.value, true));

    // ---- map: the index by municipality; grey where the tiger mosquito is not recorded ----
    const map = P.baseMap("map", { minZoom: 7 });   // all of Catalonia fits a phone at 7
    let color = P.indexColor(tops[part]);
    const NONE = "#e9e9e9";
    const style = (f) => {
      const r = byId.get(f.properties.muni);
      return { fillColor: r && r.in_range ? color(val(r)) : NONE, fillOpacity: 0.85, color: "#ffffff", weight: 0.6 };
    };
    const tipHtml = (m) => {
      const r = byId.get(m);
      if (!r) return "";
      const head = `<strong>${r.name}</strong> (${r.comarca})`;
      if (!r.in_range) return head + "<br>" + t("muni.none");
      const [, lo, hi] = cols();
      return head + `<br>${t("w.index")}: ${P.fmtIndex(val(r))}<br>${t("w.interval")}: ` +
        t("w.range", { lo: P.fmtIndex(r[lo]), hi: P.fmtIndex(r[hi]) });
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
      box.replaceChildren(P.indexLegend(tops[part], t("w.index_" + part), 220));
      const keys = document.createElement("div");
      keys.className = "legend-keys";
      keys.innerHTML = `<span><span class="swatch none"></span>${t("legend.none")}</span>`;
      box.append(keys);
    };

    // ---- the chosen municipality ----
    function drawPlace() {
      const r = byId.get(chosen);
      const [, lo, hi] = cols();
      $("place-title").textContent = `${r.name} (${r.comarca})`;
      if (!r.in_range) {
        $("place-panel").innerHTML = `<p>${t("muni.place.none_html", { name: r.name })}</p>`;
        $("strip-title").textContent = "";
        $("strip-sub").textContent = "";
        $("strip").replaceChildren();
        return;
      }
      $("place-panel").innerHTML =
        `<div class="value">${P.fmtIndex(val(r))}</div>` +
        `<p>${t("muni.place.value_html", { part: t("part." + part + ".of"), lo: P.fmtIndex(r[lo]), hi: P.fmtIndex(r[hi]),
                                          rank: rank.get(r.muni), n: inRange.length, year: info.year })}</p>` +
        `<p>${t(!r.reports ? "muni.place.n.none_html" : r.reports === 1 ? "muni.place.n.one_html" : "muni.place.n_html",
                { reports: P.fmtNum(r.reports, 0) })}</p>` +
        `<p>${recorded(r)}</p>`;
      drawStrip(r);
    }
    // how the tiger mosquito is recorded there: its first confirmed report (by the experts, else by the experts or the AI)
    // and its status in the status map of the species
    function recorded(r) {
      const out = [];
      if (r.first_year) out.push(t("muni.place.first_html", { first: r.first_year }));
      else if (r.first_year_reports) out.push(t("muni.place.first_reports_html", { first: r.first_year_reports }));
      if (r.status) out.push(t("muni.place.status_html", { status: t("species.status." + r.status) }));
      return out.join(" ");
    }
    // where it stands: every municipality's value as a tick, the chosen one's interval and value over them
    function drawStrip(r) {
      const el = $("strip");
      const width = Math.max(280, Math.floor(el.clientWidth || 480));
      const [m, lo, hi] = cols();
      $("strip-title").textContent = t("muni.strip.title");
      $("strip-sub").textContent = t("muni.strip.sub", { n: inRange.length });
      // every municipality's value inside the axis, and the chosen one's interval
      const xmax = Math.max(tops[part], d3.max(inRange, (d) => d[m]) || 0, r[hi] || 0);
      el.replaceChildren(Plot.plot({
        width, height: 74, marginLeft: 10, marginRight: 16, marginTop: 6, marginBottom: 30,
        style: { fontFamily: "inherit", fontSize: "11px", color: P.INK2, overflow: "visible" },
        x: { domain: [0, xmax], label: null, tickFormat: (x) => (x === 0 ? "0" : P.fmtIndex(x)), ticks: 5 },
        y: { domain: [0, 1], axis: null },
        marks: [
          Plot.tickX(inRange, { x: m, y1: 0.15, y2: 0.85, stroke: "#bdbdbd", strokeWidth: 1 }),
          Plot.rect([r], { x1: lo, x2: hi, y1: 0.32, y2: 0.68, fill: P.COLOR.presence, fillOpacity: 0.35 }),
          Plot.dot([r], { x: m, y: 0.5, r: 5, fill: P.COLOR.presence, stroke: "#ffffff", strokeWidth: 1.5 }),
        ],
      }));
    }

    // ---- the municipalities, highest first; those where the tiger mosquito is not recorded below ----
    function drawTable() {
      const [m, lo, hi] = cols();
      const xmax = d3.max(inRange, (r) => r[hi]) || 1;
      const bar = (r) => {
        const x = (v) => (100 * v) / xmax;
        return `<svg class="bar" width="104" height="12" viewBox="-2 0 104 12" aria-hidden="true">` +
          `<line x1="0" x2="100" y1="6" y2="6" stroke="#e6e6e6"></line>` +
          `<line x1="${x(r[lo]).toFixed(1)}" x2="${x(r[hi]).toFixed(1)}" y1="6" y2="6" stroke="${P.COLOR.presence}" stroke-opacity="0.5" stroke-width="4"></line>` +
          `<circle cx="${x(r[m]).toFixed(1)}" cy="6" r="3" fill="${P.COLOR.presence}"></circle></svg>`;
      };
      const rs = inRange.slice().sort((a, b) => d3.descending(a[m], b[m]));
      $("table-title").textContent = t("muni.table.title", { year: info.year });
      $("table-sub").textContent = t("muni.table.sub_" + part);
      const head = `<thead><tr><th class="num">${t("w.rank")}</th><th>${t("w.municipality")}</th><th>${t("w.comarca")}</th>` +
        `<th class="num">${t("w.index")}</th><th class="num">${t("w.interval")}</th><th></th><th class="num">${t("w.reports")}</th>` +
        `</tr></thead>`;
      const body = rs.map((r, i) => {
        return `<tr data-m="${r.muni}"${r.muni === chosen ? ` class="selected"` : ""}><td class="num">${i + 1}</td><td>${r.name}</td><td>${r.comarca}</td>` +
          `<td class="num">${P.fmtIndex(r[m])}</td><td class="num">${t("w.range", { lo: P.fmtIndex(r[lo]), hi: P.fmtIndex(r[hi]) })}</td>` +
          `<td>${bar(r)}</td><td class="num">${P.fmtNum(r.reports, 0)}</td></tr>`;
      }).join("");
      const table = $("table");
      table.innerHTML = head + "<tbody>" + body + "</tbody>";
      table.querySelectorAll("tbody tr").forEach((tr) => tr.addEventListener("click", () => choose(tr.dataset.m, true)));
      const out = rows.filter((r) => !r.in_range).sort((a, b) => a.name.localeCompare(b.name, P.locale));
      $("out-list").innerHTML = `<summary>${t("muni.out.summary", { n: out.length })}</summary><p>` +
        out.map((r) => `<a href="#muni=${r.muni}" data-m="${r.muni}">${r.name}</a>`).join(", ") + "</p>";
      $("out-list").querySelectorAll("a[data-m]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); choose(a.dataset.m, true); }));
    }

    // ---- the robustness checks: the values that rest on few reports or on one or two participants (the file's flags),
    // and the model's step 8 (one report per participant, municipality and week), when the model's folder has it ----
    function drawRobust() {
      const count = (f) => P.fmtNum(inRange.filter(f).length, 0);
      const min = info.municipalities.few_reports;
      let html = t("robust.few_html", { n: P.fmtNum(inRange.length, 0), few: count((r) => r.few_reports), none: count((r) => !r.reports),
                                        few_part: count((r) => r.few_participants), min });
      const rb = info.robustness;
      if (rb && rb.spearman != null && rb.largest_fall) {
        const solid = rb.spearman_solid != null
          ? t("robust.solid", { spearman: P.fmtNum(rb.spearman_solid, 2), solid: P.fmtNum(rb.solid, 0), min }) : "";
        html += t("robust.check_html", { presences: P.fmtNum(rb.presences, 0), presences_comparison: P.fmtNum(rb.presences_comparison, 0),
                                         m: P.fmtNum(rb.municipalities, 0), spearman: P.fmtNum(rb.spearman, 2), solid_part: solid,
                                         top: rb.top, top_shared: rb.top_shared, fall_from: rb.largest_fall.from, fall_to: rb.largest_fall.to });
      }
      $("robust-body").innerHTML = html;
    }

    function titles() {
      $("map-title").textContent = t("muni.map.title_" + part, { year: info.year });
      buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.p === part)));
    }
    // a choice from the list or the table moves the map to the municipality
    function choose(m, pan) {
      if (!byId.has(m)) return;
      chosen = m;
      select.value = m;
      drawOutline();
      drawPlace();
      drawTable();
      remember();
      if (pan) {
        const l = layer.getLayers().find((x) => x.feature.properties.muni === m);
        if (l) map.fitBounds(l.getBounds(), { maxZoom: 11, padding: [40, 40] });
        $("place-title").scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }
    function onPart() {
      color = P.indexColor(tops[part]);
      rank = ranks();
      titles();
      layer.setStyle(style);
      drawLegend();
      drawPlace();
      drawTable();
      remember();
    }
    $("note").innerHTML = t("muni.note_html", { ...words, csv: P.dataUrl(info.municipalities.file), geo: P.dataUrl(info.municipalities.geo) });
    titles();
    drawLegend();
    drawPlace();
    drawTable();
    drawRobust();
    P.onResize(() => { drawPlace(); map.invalidateSize(); });
  }
})();
