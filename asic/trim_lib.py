"""trim_lib.py LIB_IN LIB_OUT EXCLUDE_LIST... -- drop excluded cells from a Liberty file
(the PDK's 'no_synth' / 'drc_exclude' lists, plus wildcard patterns) so synthesis cannot use them."""
import re, sys, fnmatch
src, dst, *excl = sys.argv[1:]
pats = [l.strip() for f in excl for l in open(f) if l.strip() and not l.startswith('#')]
def excluded(name): return any(fnmatch.fnmatchcase(name, p) for p in pats)
text = open(src).read()
out, i, n = [], 0, 0
for m in re.finditer(r'\n\s*cell\s*\(\s*"?([A-Za-z0-9_]+)"?\s*\)\s*\{', text):
    if m.start() < i: continue
    name = m.group(1)
    if not excluded(name): continue
    depth, j = 0, m.end() - 1
    while True:
        c = text[j]
        if c == '{': depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0: break
        j += 1
    out.append(text[i:m.start()]); i = j + 1; n += 1
out.append(text[i:])
open(dst, 'w').write(''.join(out))
print(f"trim_lib: removed {n} cells")
