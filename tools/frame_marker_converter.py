#!/usr/bin/env python3
"""Convert marker CSV to half-open integer frame intervals; read-only input."""
import argparse
import csv
from fractions import Fraction
import io
from pathlib import Path
import re
import sys

MAX_BYTES, MAX_ROWS = 1024 * 1024, 10000
HEADERS = ['marker_name', 'start_ms', 'end_ms']


def frame_rate(value):
    if not re.fullmatch(r'[0-9]{1,6}(?:\.[0-9]{1,6}|/[0-9]{1,6})?', value):
        raise ValueError('invalid fps')
    try: fps = Fraction(value)
    except ZeroDivisionError: raise ValueError('invalid fps') from None
    if not 1 <= fps <= 240:
        raise ValueError('fps outside supported range')
    return fps


def marker_rows(path, fps):
    if str(path).startswith(('//','\\\\')): raise ValueError('network paths are unsupported')
    with Path(path).open('rb') as f:
        raw = f.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise ValueError('CSV too large')
    reader = csv.reader(io.StringIO(raw.decode('utf-8-sig'),newline=''),strict=True)
    if next(reader,None) != HEADERS:
        raise ValueError('expected marker_name,start_ms,end_ms header')
    rows=[]; prior_start=-1; prior_end=0
    divisor=1000*fps.denominator
    for index,row in enumerate(reader,2):
        if index > MAX_ROWS+1 or len(row)!=3:
            raise ValueError(f'invalid row {index}')
        label,begin,end=row
        if not label.strip() or label!=label.strip() or len(label)>120 or label[0] in '=+-@' or re.search(r'[\x00-\x1f\x7f]',label):
            raise ValueError(f'invalid marker label on row {index}')
        if any(not re.fullmatch(r'[0-9]{1,12}',v) for v in (begin,end)):
            raise ValueError(f'invalid integer milliseconds on row {index}')
        start,stop=int(begin),int(end)
        if stop<=start or start<prior_start:
            raise ValueError(f'nonpositive or unsorted interval on row {index}')
        first=start*fps.numerator//divisor;last=stop*fps.numerator//divisor
        flags=[]
        if start<prior_end: flags.append('overlap')
        if last<=first: flags.append('quantized_empty')
        rows.append([label,begin,end,first,last,';'.join(flags) or 'ok'])
        prior_start=start;prior_end=max(prior_end,stop)
    if not rows: raise ValueError('no marker rows')
    return rows


def main():
    p=argparse.ArgumentParser(description=__doc__,epilog='Both endpoint frame indices use floor(ms × fps / 1000). End is exclusive; intervals that collapse are flagged, never extended.')
    p.add_argument('csv_file');p.add_argument('--fps',default='60',help='Integer, decimal or rational frames per second; default 60');args=p.parse_args()
    try: rows=marker_rows(args.csv_file,frame_rate(args.fps))
    except (OSError,UnicodeError,ValueError,csv.Error) as e:
        print('Invalid marker CSV: '+str(e).splitlines()[0][:160],file=sys.stderr);return 2
    writer=csv.writer(sys.stdout,lineterminator='\n');writer.writerow(HEADERS+['frame_start','frame_end_exclusive','status']);writer.writerows(rows)
    return 1 if any(row[-1]!='ok' for row in rows) else 0

if __name__ == '__main__': raise SystemExit(main())
