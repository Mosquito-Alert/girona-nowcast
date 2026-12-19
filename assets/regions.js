/* Shared by the pages of the regions other than Barcelona (regions/pages), after portal.js: the presence model's
   index (its format, colours and legend) and the part of a municipality its value is taken over. */
(function () {
  "use strict";
  const P = window.Portal;
  // The index from 0 to 1: two decimals from 0.1, three below, four below 0.01.
  P.fmtIndex = (x) => (x == null || isNaN(x) ? "–" : x >= 0.095 ? P.fmtNum(x, 2) : x >= 0.0095 ? P.fmtNum(x, 3) : P.fmtNum(x, 4));
  // its colours: the portal's ramp of the probability of presence, from 0 to the top of the scale
  P.indexColor = (top) => P.colorFn("presence", top);
  P.indexLegend = (top, label, width = 240) => Plot.legend({
    color: { type: "linear", domain: P.rampDomain(top), range: P.RAMP.presence, interpolate: "rgb", clamp: true, label,
             tickFormat: (x) => (x === 0 ? "0" : P.fmtNum(x, x >= 0.01 ? 2 : 3)) },
    width, ticks: 5, style: { fontFamily: "inherit", fontSize: "11px" } });
  // The part of each municipality its value is taken over: its built-up areas or all of it.
  P.partCols = (part) => (part === "all" ? ["index_all_mean", "index_all_q05", "index_all_q95"] : ["index_mean", "index_q05", "index_q95"]);
})();
