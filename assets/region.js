/* The region the pages show: written from regions/girona.yml by scripts/regions/build_portal.sh. */
window.PORTAL_REGION = {
  "id": "girona",
  "tz": "Europe/Madrid",
  "data": "../girona-nowcast-data/",
  "languages": ["en", "ca", "es"],
  "pages": ["index.html", "municipalities.html", "map100.html", "about.html"],
  "measures": ["smart_trap_catch"],
  "season_measure": "smart_trap_catch",
  "inputs": ["weather", "smart_traps"],
  "basemap": "icgc",
  "min_zoom": 7,
  "funding_footer": true,
  "cells": false,
  "muni_series": true,
  "check_trap": true,
  "first_day": "2025-01-01"
};
