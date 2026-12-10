"""يبني بيانات الجغرافيا والمؤسسات للموقع من القوائم الرسمية (data.gov.ma، يوليوز 2026).
المخرجات: public/data/geo.json (الجهات والأقاليم) و public/data/s/<id>.json (جماعات ومؤسسات كل إقليم)."""
import io, os, re, json, collections, unicodedata, openpyxl

SRC = r'C:/Users/pc/AppData/Local/Temp/ds/'
OUT = r'C:/Users/pc/Desktop/icorrected-site-repo/public/data/'

REG_AR = {
    'Tanger-Tetouan-Al Hoceima': 'طنجة - تطوان - الحسيمة', 'Oriental': 'الشرق', 'Fès-Meknès': 'فاس - مكناس',
    'Rabat-Salé-Kénitra': 'الرباط - سلا - القنيطرة', 'Béni Mellal-Khénifra': 'بني ملال - خنيفرة',
    'Casablanca-Settat': 'الدار البيضاء - سطات', 'Marrakech-Safi': 'مراكش - آسفي', 'Drâa-Tafilalet': 'درعة - تافيلالت',
    'Souss-Massa': 'سوس - ماسة', 'Guelmim-Oued Noun': 'كلميم - واد نون',
    'Laayoune-Sakia El Hamra': 'العيون - الساقية الحمراء', 'Eddakhla-Oued Eddahab': 'الداخلة - وادي الذهب',
}
REG_FR = {'Eddakhla-Oued Eddahab': 'Dakhla-Oued Ed-Dahab'}

# الاسم في الملف الرسمي (مقطوع عند 25 حرفًا أحيانًا) -> (الاسم الفرنسي الكامل، الاسم العربي)
PROV = {
    'Azilal': ('Azilal', 'أزيلال'), 'Béni Mellal': ('Béni Mellal', 'بني ملال'), 'Fquih Ben Salah': ('Fquih Ben Salah', 'الفقيه بن صالح'),
    'Khouribga': ('Khouribga', 'خريبكة'), 'Khénifra': ('Khénifra', 'خنيفرة'),
    'Al Fida-Mers': ('Al Fida-Mers Sultan', 'الفداء - مرس السلطان'), 'Aïn Chock': ('Aïn Chock', 'عين الشق'),
    'Aïn Sebaâ-Ha': ('Aïn Sebaâ-Hay Mohammadi', 'عين السبع - الحي المحمدي'), 'Ben M’sik': ('Ben M’sik', 'بنمسيك'),
    'Benslimane': ('Benslimane', 'بنسليمان'), 'Berrechid': ('Berrechid', 'برشيد'), 'Casablanca A': ('Casablanca-Anfa', 'الدار البيضاء - أنفا'),
    'El Jadida': ('El Jadida', 'الجديدة'), 'Hay Hassani': ('Hay Hassani', 'الحي الحسني'), 'Mohammadia': ('Mohammadia', 'المحمدية'),
    'Moulay Rachi': ('Moulay Rachid', 'مولاي رشيد'), 'Médiouna': ('Médiouna', 'مديونة'), 'Nouaceur': ('Nouaceur', 'النواصر'),
    'Settat': ('Settat', 'سطات'), 'Sidi Bennour': ('Sidi Bennour', 'سيدي بنور'), 'Sidi Bernous': ('Sidi Bernoussi', 'سيدي البرنوصي'),
    'Errachidia': ('Errachidia', 'الرشيدية'), 'Midelt': ('Midelt', 'ميدلت'), 'Ouarzazate': ('Ouarzazate', 'ورزازات'),
    'Tinghir': ('Tinghir', 'تنغير'), 'Zagora': ('Zagora', 'زاكورة'),
    'Aousserd': ('Aousserd', 'أوسرد'), 'Oued Ed-Dahab': ('Oued Ed-Dahab', 'وادي الذهب'),
    'Boulemane': ('Boulemane', 'بولمان'), 'El Hajeb': ('El Hajeb', 'الحاجب'), 'Fès': ('Fès', 'فاس'), 'Ifrane': ('Ifrane', 'إفران'),
    'Meknès': ('Meknès', 'مكناس'), 'Moulay Yacoub': ('Moulay Yacoub', 'مولاي يعقوب'), 'Sefrou': ('Sefrou', 'صفرو'),
    'Taounate': ('Taounate', 'تاونات'), 'Taza': ('Taza', 'تازة'),
    'Assa-Zag': ('Assa-Zag', 'أسا - الزاك'), 'Guelmim': ('Guelmim', 'كلميم'), 'Sidi Ifni': ('Sidi Ifni', 'سيدي إفني'), 'Tan-Tan': ('Tan-Tan', 'طانطان'),
    'Boujdour': ('Boujdour', 'بوجدور'), 'Es-Semara': ('Es-Semara', 'السمارة'), 'Laâyoune': ('Laâyoune', 'العيون'), 'Tarfaya': ('Tarfaya', 'طرفاية'),
    'Al Haouz': ('Al Haouz', 'الحوز'), 'Chichaoua': ('Chichaoua', 'شيشاوة'), 'El Kelâa des S': ('El Kelâa des Sraghna', 'قلعة السراغنة'),
    'Essaouira': ('Essaouira', 'الصويرة'), 'Marrakech': ('Marrakech', 'مراكش'), 'Rehamna': ('Rehamna', 'الرحامنة'),
    'Safi': ('Safi', 'آسفي'), 'Youssoufia': ('Youssoufia', 'اليوسفية'),
    'Berkane': ('Berkane', 'بركان'), 'Driouch': ('Driouch', 'الدريوش'), 'Figuig': ('Figuig', 'فكيك'), 'Guercif': ('Guercif', 'جرسيف'),
    'Jerada': ('Jerada', 'جرادة'), 'Nador': ('Nador', 'الناظور'), 'Oujda-Angad': ('Oujda-Angad', 'وجدة - أنكاد'), 'Taourirt': ('Taourirt', 'تاوريرت'),
    'Khémisset': ('Khémisset', 'الخميسات'), 'Kénitra': ('Kénitra', 'القنيطرة'), 'Rabat': ('Rabat', 'الرباط'), 'Salé': ('Salé', 'سلا'),
    'Sidi Kacem': ('Sidi Kacem', 'سيدي قاسم'), 'Sidi Slimane': ('Sidi Slimane', 'سيدي سليمان'), 'Skhirate- Tém': ('Skhirate-Témara', 'الصخيرات - تمارة'),
    'Agadir-Ida -O': ('Agadir-Ida Ou Tanane', 'أكادير إداوتنان'), 'Chtouka- Ait Ba': ('Chtouka-Aït Baha', 'اشتوكة آيت باها'),
    'Inezgane- Ait': ('Inezgane-Aït Melloul', 'إنزكان - آيت ملول'), 'Taroudannt': ('Taroudannt', 'تارودانت'), 'Tata': ('Tata', 'طاطا'), 'Tiznit': ('Tiznit', 'تيزنيت'),
    'Al Hoceima': ('Al Hoceima', 'الحسيمة'), 'Chefchaouen': ('Chefchaouen', 'شفشاون'), 'Fahs-Anjra': ('Fahs-Anjra', 'الفحص - أنجرة'),
    'Larache': ('Larache', 'العرائش'), 'M\'Diq-Fnideq': ('M’Diq-Fnideq', 'المضيق - الفنيدق'), 'Ouezzane': ('Ouezzane', 'وزان'),
    'Tanger-Assila': ('Tanger-Assilah', 'طنجة - أصيلة'), 'Tétouan': ('Tétouan', 'تطوان'),
}
TYPES = [('prim26', 'p'), ('col26', 'c'), ('qua26', 'q'), ('priv26', 'v')]


def clean_prov(p):
    p = re.sub(r'\s+', ' ', p or '').strip()
    p = re.sub(r'^(Province|Préfecture|Préf\. d’Arr\.)\s*:?\s*', '', p).strip()
    return p


def clean_commune(c):
    return re.sub(r'\s*\((Mun\.|Arrond\.)\)\s*$', '', re.sub(r'\s+', ' ', c or '').strip()).strip()


def slug(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


def norm(s):
    return re.sub(r'\s+', ' ', str(s if s is not None else '')).strip()


rows = []
for f, t in TYPES:
    ws = openpyxl.load_workbook(SRC + f + '.xlsx', read_only=True).worksheets[0]
    for r in list(ws.iter_rows(values_only=True))[1:]:
        if r and r[0]:
            rows.append((t,) + tuple(('' if x is None else str(x).strip()) for x in r[:7]))

missing = set()
regions = collections.OrderedDict()
by_prov = collections.defaultdict(list)
for t, nl, na, _al, _aa, com, prov, reg in rows:
    key = clean_prov(prov)
    if key not in PROV:
        missing.add(key)
        continue
    fr, ar = PROV[key]
    reg = (reg or '').strip()
    regions.setdefault(reg, {})[fr] = ar
    by_prov[(reg, fr)].append((t, norm(na) or norm(nl), norm(nl), clean_commune(com)))
if missing:
    raise SystemExit('unmapped provinces: %s' % sorted(missing))

os.makedirs(OUT + 's', exist_ok=True)
for fn in os.listdir(OUT + 's'):
    os.remove(OUT + 's/' + fn)
geo = {'src': 'data.gov.ma · وزارة التربية الوطنية · يوليوز 2026', 'regions': []}
total = 0
for reg in sorted(regions, key=lambda r: REG_AR.get(r, r)):
    provs = []
    for fr in sorted(regions[reg], key=lambda x: regions[reg][x]):
        ar = regions[reg][fr]
        pid = slug(fr)
        items = by_prov[(reg, fr)]
        coms = sorted({c for *_x, c in items if c}, key=lambda c: c.lower())
        idx = {c: i for i, c in enumerate(coms)}
        seen = set()
        schools = []
        for t, na, nl, c in items:
            k = (t, na, c)
            if k in seen:
                continue
            seen.add(k)
            schools.append([na, nl if nl.lower() != na.lower() else '', idx.get(c, -1), t])
        schools.sort(key=lambda s: (s[2], s[0]))
        io.open(OUT + 's/%s.json' % pid, 'w', encoding='utf-8').write(json.dumps({'c': coms, 's': schools}, ensure_ascii=False, separators=(',', ':')))
        total += len(schools)
        provs.append({'id': pid, 'fr': fr, 'ar': ar, 'n': len(schools)})
    geo['regions'].append({'id': slug(reg), 'fr': REG_FR.get(reg, reg), 'ar': REG_AR[reg], 'provs': provs})
io.open(OUT + 'geo.json', 'w', encoding='utf-8').write(json.dumps(geo, ensure_ascii=False, separators=(',', ':')))
print('regions', len(geo['regions']), 'provinces', sum(len(r['provs']) for r in geo['regions']), 'schools', total, 'of', len(rows))
