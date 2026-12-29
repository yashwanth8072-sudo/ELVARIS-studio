"""Developer tool: the window's own font. python tools/build-ui-fonts.py <PlusJakartaSans[wght].ttf> ui/fonts   (SIL Open Font License 1.1)"""
import os, sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset
KEEP = [*range(0x20, 0x7F), *range(0xA0, 0x180), 0x20B9, 0x20AC, *range(0x2010, 0x2040), *range(0x2190, 0x2194), 0x2212, 0x2260, 0x2264, 0x2265]
for w in (400, 600, 700):
    f = instancer.instantiateVariableFont(TTFont(sys.argv[1]), {'wght': w}); o = subset.Options(); o.layout_features = ['*']; o.hinting = False; s = subset.Subsetter(o); s.populate(unicodes=KEEP); s.subset(f); f.flavor = None
    p = os.path.join(sys.argv[2], f'Jakarta-{w}.ttf'); f.save(p); print(p, os.path.getsize(p))
