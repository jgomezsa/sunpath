# Daywheel

Sunrise, sunset, dawn and dusk times, a year graph of daylight, the sun path and analemma,
and clear-sky solar energy and solar-panel estimates for any place on Earth.

**Live site:** https://jgomezsa.github.io/sunpath/

## Features

- Find a place by searching, typing coordinates, clicking the map or using your location.
- Pick any day; a table shows how sunrise, sunset, dawn and dusk change over the following (or previous) months.
- Year graph of night, dawn, daylight and dusk, including daylight-saving changes.
- Clear-sky solar energy through the year: intensity by hour and energy per day.
- Solar panel comparison: choose tilt and direction (or let it find the best angle for the whole year
  or for the worst month), and only count the hours that matter to you.
- Sun path diagram with the solstices, the equinox and the analemma for any time of day.

Available in English, Spanish, French, Portuguese, German, Italian, Russian and Japanese: the page picks your browser's language
and has a selector in the top-right corner.

All calculations run in the browser: the NOAA solar position algorithm for the sun, and the
Ineichen–Perez clear-sky model for irradiance.

## Running locally

It is a static site with no build step. Serve the folder with any web server, for example:

```sh
python -m http.server 8765
```

and open http://localhost:8765/.

## Data and licences

- Code and texts: © 2026 jgomezsa. All rights reserved. No licence is granted to copy, modify or redistribute this code.
- Map data and reverse geocoding: © OpenStreetMap contributors (ODbL), Nominatim.
- Place search, time zones and elevation: Open-Meteo.com (CC BY 4.0), based on GeoNames.
- Map library: Leaflet 1.9.4 (BSD 2-Clause), included in `vendor/leaflet/`.

See [legal.html](legal.html) for the legal notice, privacy and cookie information (also in each supported language: `legal.es.html`, `legal.fr.html`, …).
