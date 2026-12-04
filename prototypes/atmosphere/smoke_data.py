"""Small, bounded NASA GEOS-FP column-aerosol subset (no raster downloads)."""
import math
import re
import time
from datetime import datetime, timedelta, timezone
import requests

SOURCE = 'https://opendap.nccs.nasa.gov/dods/GEOS-5/fp/0.25_deg/fcast/tavg3_2d_aer_Nx.latest'
CACHE = {}

def parse_series(text, name, count):
    match = re.search(r'^'+name+r', \[\d+\]\[1\]\[1\]\n(.*?)^time,', text, re.M | re.S)
    if not match:
        raise ValueError('NASA subset format unavailable')
    values = [float(v) for v in re.findall(r'^\[\d+\]\[0\],\s*([^\s,]+)', match[1], re.M)]
    times = re.search(r'^time, \[\d+\]\n([^\n]+)', text, re.M)
    if len(values) != count or not times:
        raise ValueError('Incomplete NASA subset')
    days = [float(v) for v in times[1].split(',')]
    if len(days) != count:
        raise ValueError('Incomplete NASA times')
    # GDS uses days since 1-1-1; Jan 1 of year 1 is day zero.
    epoch = datetime(1, 1, 1, tzinfo=timezone.utc)
    return [(epoch + timedelta(days=d)).timestamp()*1000 for d in days], [v if math.isfinite(v) and 0 <= v < 100 else None for v in values]

def retrieve(lat, lon):
    if not math.isfinite(lat+lon) or not -90 <= lat <= 90 or not -180 <= lon <= 180:
        raise ValueError('Invalid coordinates')
    y = min(720, max(0, math.floor((lat+90)/.25+.5)))
    x = math.floor(((lon+180) % 360)/.3125+.5) % 1152
    key = (y, x)
    if key in CACHE and time.monotonic()-CACHE[key][0] < 1800:
        return CACHE[key][1]
    def get(suffix):
        r = requests.get(SOURCE+suffix, timeout=25, allow_redirects=False)
        r.raise_for_status()
        if len(r.content) > 2000000:
            raise ValueError('Unexpected NASA response size')
        return r.text
    dds = get('.dds')
    match = re.search(r'Float32 totexttau\[time = (\d+)\]', dds)
    if not match or not 1 <= int(match[1]) <= 100:
        raise ValueError('NASA forecast metadata unavailable')
    n = int(match[1])
    # GDS's ancient-origin numeric calendar differs from Python's proleptic
    # Gregorian calendar. Anchor to its explicit forecast start, use deltas only.
    das = get('.das')
    start = re.search(r'grads_min "(\d\d:\d\dz\d\d[a-zA-Z]{3}\d{4})"', das)
    if not start:
        raise ValueError('NASA forecast start unavailable')
    start_ms = datetime.strptime(start[1], '%H:%Mz%d%b%Y').replace(tzinfo=timezone.utc).timestamp()*1000
    series = {}
    for name in ('totexttau', 'brexttau'):
        times, series[name] = parse_series(get(f'.asc?{name}[0:{n-1}][{y}:{y}][{x}:{x}]'), name, n)
        if 'time' in series and series['time'] != times:
            raise ValueError('NASA forecast changed during retrieval; retry')
        series['time'] = times
    data = {'source': SOURCE, 'lat': y*.25-90, 'lon': x*.3125-180,
            'fetchedAt': datetime.now(timezone.utc).isoformat(), **series}
    data['time'] = [start_ms+t-series['time'][0] for t in series['time']]
    if len(CACHE) >= 32:
        CACHE.pop(next(iter(CACHE)))
    CACHE[key] = (time.monotonic(), data)
    return data
