# Delivery area search

Place names, districts and postal data adapted from [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Coordinates describe localities, not individual houses. PIN results can be approximate.

Download the [India place dump](https://download.geonames.org/export/dump/IN.zip) and [India postal dump](https://download.geonames.org/export/zip/IN.zip) as separate archives. From the repository root, run `python backend/scripts/build_places.py places.zip postal.zip`. Commit both generated files together.

The script selects populated places, joins administrative labels, normalizes search keys and compresses each three-character prefix separately. The JSON directory gives the byte offset and length of each compressed block. The service reads only the matching block on demand.

Run `python backend/scripts/build_reverse.py` after rebuilding the place directory. Commit both india-grid files together. These quarter-degree blocks contain populated places from the same GeoNames data. Reverse lookup excludes approximate postal centroids and returns a nearby locality within 3 km. It cannot identify a house or street.
