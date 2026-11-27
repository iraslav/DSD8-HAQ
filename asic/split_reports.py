"""split_reports.py -- read OpenROAD output on stdin, write each "### <file>" section to that file"""
import sys
out = None
for line in sys.stdin:
    if line.startswith("### "):
        if out: out.close()
        name = line[4:].strip()
        out = None if name == "end" else open(name, "w")
        continue
    if out: out.write(line)
    else: sys.stdout.write(line)
