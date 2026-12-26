#!/usr/bin/env python3
"""One-time cartographic build for São Paulo regional locator.

Requires rasterio==1.4.3, numpy and Pillow in an isolated Python environment.
No web runtime dependency and no project data. Input dataset: ESA WorldCover
2021 v200, CC BY 4.0, https://doi.org/10.5281/zenodo.7254221.
The two public tiles contain discrete classes, not a screenshot. The optional
--input-crop accepts a previously sampled 640x640 numpy array for offline
reproduction. Default reads only the required windows from public COGs.
The source product represents 2021, not 2027, and identifies tree cover rather
than native forest. No area statistics, roads, elevation or current conditions
are inferred.
"""
import argparse
import base64
import io
import math
from pathlib import Path

import numpy as np
from PIL import Image

BASE = "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{}_Map.tif"
TOP, LEFT = -22.77, -47.61
BOTTOM = TOP - 320 / 255
RIGHT = LEFT + 320 / (255 * math.cos(math.radians(-23.4)))
N = 640
PALETTE = ["#a3ba89", "#c9d4a5", "#e6cfa0", "#b8ada4", "#b2d7e3", "#dbd1bb", "#d5cec1"]
GROUPS = {10:0,95:0,20:1,30:1,90:1,40:2,50:3,80:4,60:5,70:5,100:5,0:6}
TEMPLATE = "/** Generated from ESA WorldCover 2021 v200 discrete land-cover classes.\n * Source: https://doi.org/10.5281/zenodo.7254221 (CC BY 4.0).\n * © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data\n * (2021) processed by ESA WorldCover consortium.\n * Sampled from the official S24W048 and S27W048 COG overviews in EPSG:4326;\n * 640×640 nearest-neighbor class crop, grouped and modal 2×2 downsample.\n * This is generalized historical land cover, not present-day forest inventory.\n * Reproduce with scripts/generate-regional-landcover.py. PNG is bundled inline\n * (no API call, external tile request or additional offline cache dependency).\n */\nexport const REGIONAL_LANDCOVER_BOUNDS = {left:-47.61,bottom:-24.024901960784312,right:-46.242638914950646,top:-22.77} as const;\nexport const REGIONAL_LANDCOVER_LEGEND = [\n  { id: \"tree\", color: \"#a3ba89\", pt: \"Cobertura arbórea\", en: \"Tree cover\", codes: [10,95] },\n  { id: \"low\", color: \"#c9d4a5\", pt: \"Vegetação baixa / úmida\", en: \"Low vegetation / wetlands\", codes: [20,30,90] },\n  { id: \"crop\", color: \"#e6cfa0\", pt: \"Lavouras\", en: \"Cropland\", codes: [40] },\n  { id: \"urban\", color: \"#b8ada4\", pt: \"Área construída\", en: \"Built-up\", codes: [50] },\n  { id: \"water\", color: \"#b2d7e3\", pt: \"Água\", en: \"Water\", codes: [80] },\n  { id: \"other\", color: \"#dbd1bb\", pt: \"Solo exposto / outros\", en: \"Bare ground / other\", codes: [60,70,100] },\n  { id: \"unknown\", color: \"#d5cec1\", pt: \"Sem classificação\", en: \"Unclassified\", codes: [0] },\n] as const;\nexport const REGIONAL_LANDCOVER_DATA_URI =\n  \"data:image/png;base64,__PNG_BASE64__\";\n"

def sample_worldcover():
    import rasterio
    from rasterio.windows import from_bounds
    from rasterio.enums import Resampling

    split = round((TOP + 24) / (TOP - BOTTOM) * N)
    boundary = TOP - (TOP - BOTTOM) * split / N
    parts = []
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
                      CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",
                      GDAL_HTTP_TIMEOUT="25", GDAL_HTTP_MAX_RETRY="1",
                      VSI_CACHE="TRUE"):
        for tile, low, high, height in (("S24W048", boundary, TOP, split),
                                         ("S27W048", BOTTOM, boundary, N-split)):
            with rasterio.open(BASE.format(tile)) as ds:
                if ds.crs.to_epsg() != 4326:
                    raise ValueError("unexpected coordinate system")
                # Nearest preserves categorical class codes; use COG overviews
                # rather than implying original 10m precision in the map.
                part = ds.read(1, window=from_bounds(LEFT, low, RIGHT, high, ds.transform),
                               out_shape=(height,N), resampling=Resampling.nearest,
                               boundless=True, fill_value=0)
                parts.append(part)
    return np.vstack(parts)

def render(raw):
    if raw.shape != (N,N) or raw.dtype != np.uint8:
        raise ValueError("expected 640×640 uint8 ESA class crop")
    lut = np.full(256, 6, np.uint8)
    for key,value in GROUPS.items():
        lut[key] = value
    grid = lut[raw]
    blocks = grid.reshape(320,2,320,2).transpose(0,2,1,3).reshape(320,320,4)
    counts = np.stack([(blocks==i).sum(axis=-1) for i in range(len(PALETTE))], axis=-1)
    maxct = counts.max(axis=-1)
    coded = counts.argmax(axis=-1)
    # Modal 2×2 aggregate; deterministic first tied sample in row-major order.
    for i in range(3,-1,-1):
        x = blocks[:,:,i]
        good = np.take_along_axis(counts, x[...,None], axis=-1)[...,0] == maxct
        coded = np.where(good, x, coded)
    rgb = [tuple(int(c[j:j+2],16) for j in (1,3,5)) for c in PALETTE]
    image = Image.fromarray(coded.astype(np.uint8),"P")
    image.putpalette([v for c in rgb for v in c]+[0]*(768-len(rgb)*3))
    result = io.BytesIO()
    image.save(result, format="PNG", optimize=True)
    return result.getvalue()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input-crop", type=Path)
    parser.add_argument("--save-crop", type=Path)
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parent.parent/"src/routes/journey/regionalLandcover2021.ts")
    args = parser.parse_args()
    raw = np.load(args.input_crop, allow_pickle=False) if args.input_crop else sample_worldcover()
    if args.save_crop:
        np.save(args.save_crop, raw, allow_pickle=False)
    png = base64.b64encode(render(raw)).decode("ascii")
    args.output.write_text(TEMPLATE.replace("__PNG_BASE64__",png), encoding="utf-8")

if __name__ == "__main__":
    main()
