"""Download the pipeline inputs into the cache folder. Skips files that exist.

Usage: python download.py [cache_dir]
"""

import os
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import region

GEOFABRIK = "https://download.geofabrik.de/europe/{}-latest.osm.pbf"
DEM = "https://copernicus-dem-30m.s3.amazonaws.com/{0}/{0}.tif"
PARALLEL = 8
RETRY_WAITS = (5, 20, 60)  # seconds


def dem_name(lat, lon):
    return f"Copernicus_DSM_COG_10_N{lat:02d}_00_E{lon:03d}_00_DEM"


GTFS = "https://download.gtfs.de/germany/{}/latest.zip"
GTFS_FEEDS = ("rv_free", "fv_free")
GTFS_MAX_AGE_DAYS = 7  # a feed covers about a month from its date


def fetch(url, path, max_age_days=None):
    if os.path.exists(path) and (max_age_days is None or time.time() - os.path.getmtime(path) < max_age_days * 86400):
        return
    print(f"get {url}", flush=True)
    tmp = path + ".part"
    for wait in (*RETRY_WAITS, None):
        try:
            urllib.request.urlretrieve(url, tmp)
            break
        except OSError as e:
            # Tiles over sea or outside the DEM do not exist.
            if isinstance(e, urllib.error.HTTPError) and e.code == 404:
                print(f"404, skipped {url}", flush=True)
                return
            if wait is None:
                raise
            print(f"{e}, again in {wait} s: {url}", flush=True)
            time.sleep(wait)
    os.replace(tmp, path)


def gtfs(cache):
    """The gtfs.de timetables for the train reach (reach.py)."""
    os.makedirs(os.path.join(cache, "gtfs"), exist_ok=True)
    for f in GTFS_FEEDS:
        fetch(GTFS.format(f), os.path.join(cache, "gtfs", f"{f}.zip"), GTFS_MAX_AGE_DAYS)


GE250 = "https://daten.gdz.bkg.bund.de/produkte/sonstige/ge250/aktuell/ge250.utm32s.shape.zip"


def ge250(cache):
    """BKG areas with the tourism regions (areas.py)."""
    os.makedirs(os.path.join(cache, "ge250"), exist_ok=True)
    fetch(GE250, os.path.join(cache, "ge250", "ge250.utm32s.shape.zip"))


def osm_paths(cache, area):
    """The downloaded OSM files of the area."""
    return [os.path.join(cache, "osm", f"{os.path.basename(p)}-latest.osm.pbf") for p in region.extracts(area)]


def main(cache, area=region.ID):
    gtfs(cache)
    ge250(cache)
    os.makedirs(os.path.join(cache, "osm"), exist_ok=True)
    os.makedirs(os.path.join(cache, "dem"), exist_ok=True)
    jobs = [(GEOFABRIK.format(p), path) for p, path in zip(region.extracts(area), osm_paths(cache, area))]
    for lat, lon in region.DEM_TILES:
        name = dem_name(lat, lon)
        jobs.append((DEM.format(name), os.path.join(cache, "dem", f"{name}.tif")))
    # One DEM tile alone gets only a fraction of the bandwidth.
    with ThreadPoolExecutor(PARALLEL) as pool:
        for f in [pool.submit(fetch, url, p) for url, p in jobs]:
            f.result()


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "cache"))
