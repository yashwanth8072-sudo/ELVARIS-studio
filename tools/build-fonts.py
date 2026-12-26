"""Developer tool: makes the studio's static, subset fonts from Google Fonts sources (all OFL / Apache-2.0).
   python tools/build-fonts.py <folder with the downloaded .ttf files> assets/fonts
"""
import json, os, sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset

SRC, OUT = sys.argv[1], sys.argv[2]
LATIN = list(range(0x20, 0x7F)) + list(range(0xA0, 0x180)) + [0x192, 0x218, 0x219, 0x21A, 0x21B, 0x2C6, 0x2DC, 0x131, 0x1E9E] + \
    [0x2010, 0x2011, 0x2012, 0x2013, 0x2014, 0x2015, 0x2018, 0x2019, 0x201A, 0x201C, 0x201D, 0x201E, 0x2020, 0x2022, 0x2026, 0x2030, 0x2032, 0x2033, 0x2039, 0x203A, 0x2044,
     0x20AC, 0x20B9, 0x20BF, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193, 0x2212, 0x2215, 0x2248, 0x2260, 0x2264, 0x2265, 0x221E, 0x25CF, 0x2605, 0x2606, 0x2713, 0x2715, 0x00D7]
DEVA = list(range(0x900, 0x980)) + list(range(0xA8E0, 0xA900)) + [0x200C, 0x200D, 0x25CC]
# file, family, axis pins, extra script, licence
JOBS = [
    ('MontserratVF.ttf', 'EL Montserrat', {'wght': 900}, 0, 'OFL'),
    ('Anton.ttf', 'EL Anton', None, 0, 'OFL'), ('Bangers.ttf', 'EL Bangers', None, 0, 'OFL'), ('LuckiestGuy.ttf', 'EL Luckiest', None, 0, 'Apache-2.0'),
    ('BebasNeue.ttf', 'EL Bebas', None, 0, 'OFL'), ('SpecialElite.ttf', 'EL Elite', None, 0, 'Apache-2.0'), ('CourierPrimeB.ttf', 'EL Courier', None, 0, 'OFL'),
    ('PoppinsXB.ttf', 'EL Poppins', None, 1, 'OFL'), ('PoppinsSB.ttf', 'EL Poppins Semi', None, 1, 'OFL'),
    ('ArchivoVF.ttf', 'EL Archivo Black', {'wght': 900, 'wdth': 100}, 0, 'OFL'), ('ArchivoVF.ttf', 'EL Archivo Wide', {'wght': 800, 'wdth': 125}, 0, 'OFL'),
    ('ArchivoVF.ttf', 'EL Archivo', {'wght': 600, 'wdth': 100}, 0, 'OFL'), ('ArchivoVF.ttf', 'EL Archivo Narrow', {'wght': 700, 'wdth': 75}, 0, 'OFL'),
    ('ArchivoVF.ttf', 'EL Archivo Text', {'wght': 400, 'wdth': 100}, 0, 'OFL'),
    ('PlayfairVF.ttf', 'EL Playfair', {'wght': 900}, 0, 'OFL'), ('PlayfairIVF.ttf', 'EL Playfair Italic', {'wght': 800}, 0, 'OFL'),
    ('OxaniumVF.ttf', 'EL Oxanium', {'wght': 800}, 0, 'OFL'), ('OxaniumVF.ttf', 'EL Oxanium Medium', {'wght': 500}, 0, 'OFL'),
    ('FredokaVF.ttf', 'EL Fredoka', {'wght': 700, 'wdth': 100}, 0, 'OFL'), ('CabinSketch.ttf', 'EL Sketch', None, 0, 'OFL'), ('CaveatBrush.ttf', 'EL Caveat', None, 0, 'OFL'),
    ('PermanentMarker.ttf', 'EL Marker', None, 0, 'Apache-2.0'), ('JetBrainsVF.ttf', 'EL Mono', {'wght': 700}, 0, 'OFL'), ('JetBrainsVF.ttf', 'EL Mono Medium', {'wght': 500}, 0, 'OFL'),
    ('InstrumentSerif.ttf', 'EL Instrument', None, 0, 'OFL'), ('InstrumentSerifI.ttf', 'EL Instrument Italic', None, 0, 'OFL'),
    ('LoraVF.ttf', 'EL Lora', {'wght': 600}, 0, 'OFL'), ('RobotoSlabVF.ttf', 'EL Slab', {'wght': 800}, 0, 'Apache-2.0'), ('AlfaSlab.ttf', 'EL Alfa Slab', None, 0, 'OFL'),
    ('InterVF.ttf', 'EL Inter', {'wght': 500}, 0, 'OFL'), ('InterVF.ttf', 'EL Inter Bold', {'wght': 700}, 0, 'OFL'),
]
os.makedirs(OUT, exist_ok=True); man = []; total = 0
for f, fam, pins, deva, lic in JOBS:
    font = TTFont(os.path.join(SRC, f))
    if pins:
        have = {a.axisTag: a for a in font['fvar'].axes}; loc = {k: v for k, v in pins.items() if k in have}
        for t in have:
            if t not in loc: loc[t] = have[t].defaultValue
        font = instancer.instantiateVariableFont(font, loc, inplace=False)
    opts = subset.Options(); opts.layout_features = ['*']; opts.name_IDs = ['*']; opts.notdef_outline = True; opts.hinting = False; opts.glyph_names = False
    s = subset.Subsetter(opts); s.populate(unicodes=LATIN + (DEVA if deva else [])); s.subset(font)
    ps = fam.replace(' ', '')
    for r in list(font['name'].names):
        if r.nameID in (1, 16): r.string = fam
        elif r.nameID in (2, 17): r.string = 'Regular'
        elif r.nameID == 4: r.string = fam
        elif r.nameID == 6: r.string = ps
        elif r.nameID in (3, 18, 21, 22, 25): font['name'].removeNames(nameID=r.nameID)
    font['OS/2'].usWeightClass = 400; font['OS/2'].fsSelection = (font['OS/2'].fsSelection & ~0b100001) | 0b1000000; font['head'].macStyle = 0
    out = ps + '.ttf'; font.save(os.path.join(OUT, out)); n = os.path.getsize(os.path.join(OUT, out)); total += n
    man.append({'family': fam, 'file': out, 'deva': bool(deva), 'licence': lic})
json.dump(man, open(os.path.join(OUT, 'fonts.json'), 'w'), indent=1)
print(len(man), 'fonts', round(total / 1e6, 2), 'MB')
