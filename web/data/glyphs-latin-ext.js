// Latin Extended base glyphs, ligatures, currencies, European punctuation, and dynamic diacritic composition map.
// Guides: capTop/ascender y=15, xHeight y=42, baseline y=75, descender y=95.
Object.assign(window.IRIS_GLYPHS = window.IRIS_GLYPHS || {}, {
  // Ligatures & special European base letters
  "Æ": { w: 80, script: "latin-ext", s: [
    [[40,15],[40,75]],
    [[10,75],[40,15],[68,15]],
    [[20,55],[40,55]],
    [[40,45],[62,45]],
    [[40,75],[68,75]]
  ] },
  "æ": { w: 76, script: "latin-ext", s: [
    [["arc",25,53,13,11,212,360],[38,58.5]],
    [[38,57],["cub",28,57,11,57,11,66.3],["cub",11,72,16,75,22,75],["cub",31,75,38,68,38,58.5]],
    [[38,58.5],[66,58.5],["arc",52,58.5,14,16.5,360,45]]
  ] },
  "Œ": { w: 80, script: "latin-ext", s: [
    [[68,15],[34,15],["arc",34,45,24,30,270,90],[68,75]],
    [[44,15],[44,75]],
    [[44,45],[63,45]]
  ] },
  "œ": { w: 76, script: "latin-ext", s: [
    [["arc",24,58.5,14,16.5,0,360]],
    [[38,58.5],[66,58.5],["arc",52,58.5,14,16.5,360,45]]
  ] },
  "ß": { w: 62, script: "latin-ext", s: [
    [[15,75],[15,29],["arc",29,29,14,14,180,450],["arc",32,59,18,16,270,446]]
  ] },
  "Ø": { w: 70, script: "latin-ext", s: [
    [["arc",35,45,27,30,0,360]],
    [[11,75],[59,15]]
  ] },
  "ø": { w: 56, script: "latin-ext", s: [
    [["arc",28,58.5,19,16.5,0,360]],
    [[9,76],[47,41]]
  ] },
  "Ð": { w: 70, script: "latin-ext", s: [
    [[18,15],[34,15],["arc",34,45,24,30,270,450],[18,75],"z"],
    [[6,45],[32,45]]
  ] },
  "ð": { w: 56, script: "latin-ext", s: [
    [["arc",27,59,17,16,0,360]],
    [["arc",14,59,30,44,360,276]],
    [[21,33],[45,21]]
  ] },
  "Þ": { w: 60, script: "latin-ext", s: [
    [[14,15],[14,75]],
    [[14,27],[30,27],["arc",30,45,16,18,270,450],[14,63]]
  ] },
  "þ": { w: 58, script: "latin-ext", s: [
    [[16,15],[16,95]],
    [["arc",33,58.5,17,16.5,0,360]]
  ] },
  "Ł": { w: 54, script: "latin-ext", s: [
    [[18,15],[18,75],[46,75]],
    [[8,50],[30,36]]
  ] },
  "ł": { w: 38, script: "latin-ext", s: [
    [[19,15],[19,75]],
    [[8,50],[30,38]]
  ] },
  "Đ": { w: 70, script: "latin-ext", s: [
    [[18,15],[34,15],["arc",34,45,24,30,270,450],[18,75],"z"],
    [[6,45],[32,45]]
  ] },
  "đ": { w: 56, script: "latin-ext", s: [
    [["arc",25,58.5,17,16.5,0,360]],
    [[42,15],[42,75]],
    [[30,31],[52,31]]
  ] },
  "ı": { w: 32, script: "latin-ext", s: [
    [[16,42],[16,75]]
  ] },

  // Currencies & European punctuation / math symbols
  "€": { w: 66, script: "latin-ext", s: [
    [["arc",38,45,22,30,35,325]],
    [[6,38],[44,38]],
    [[6,52],[42,52]]
  ] },
  "£": { w: 58, script: "latin-ext", s: [
    [["arc",32,30,13,15,345,180],[19,63],[12,75],[46,75]],
    [[9,46],[38,46]]
  ] },
  "¥": { w: 64, script: "latin-ext", s: [
    [[10,15],[32,42],[54,15]],
    [[32,42],[32,75]],
    [[14,47],[50,47]],
    [[14,60],[50,60]]
  ] },
  "¢": { w: 56, script: "latin-ext", s: [
    [["arc",28,58.5,18,16.5,40,320]],
    [[28,33],[28,84]]
  ] },
  "¡": { w: 24, script: "latin-ext", s: [
    [["arc",12,28,3,3,0,360]],
    [[12,44],[12,87]]
  ] },
  "¿": { w: 44, script: "latin-ext", s: [
    [["arc",22,28,3,3,0,360]],
    [[22,44],["cub",22,56.5,13.5,59,9.9,64],["arc",22,71,14,14,150,-15]]
  ] },
  "«": { w: 52, script: "latin-ext", s: [
    [[26,44],[12,58.5],[26,73]],
    [[42,44],[28,58.5],[42,73]]
  ] },
  "»": { w: 52, script: "latin-ext", s: [
    [[10,44],[24,58.5],[10,73]],
    [[26,44],[40,58.5],[26,73]]
  ] },
  "§": { w: 54, script: "latin-ext", s: [
    [["arc",27,23,13,10,345,115],["arc",28,52,13,10,305,455]],
    [["arc",26,48,13,10,275,125],["arc",27,77,13,10,295,525]]
  ] },
  "°": { w: 36, script: "latin-ext", s: [
    [["arc",18,25,9,9,0,360]]
  ] },
  "±": { w: 48, script: "latin-ext", s: [
    [[24,25],[24,53]],
    [[10,39],[38,39]],
    [[10,69],[38,69]]
  ] },
  "×": { w: 48, script: "latin-ext", s: [
    [[11,35],[37,61]],
    [[37,35],[11,61]]
  ] },
  "÷": { w: 48, script: "latin-ext", s: [
    [[10,48],[38,48]],
    [["arc",24,32,3,3,0,360]],
    [["arc",24,64,3,3,0,360]]
  ] },
  "–": { w: 52, script: "latin-ext", s: [
    [[10,45],[42,45]]
  ] },
  "—": { w: 76, script: "latin-ext", s: [
    [[8,45],[68,45]]
  ] }
});

// Dynamic diacritic composition map: accentedChar -> [baseChar, accentName]
window.IRIS_DIACRITIC_MAP = Object.assign(window.IRIS_DIACRITIC_MAP || {}, {
  // Uppercase Western, Central, Northern, Eastern European & Turkish
  "Ё": ["Е", "umlaut"], "ё": ["е", "umlaut"], "Ї": ["І", "umlaut"], "ї": ["і", "umlaut"], "Й": ["И", "breve"], "й": ["и", "breve"],
  "À": ["A", "grave"],
  "Á": ["A", "acute"],
  "Â": ["A", "circumflex"],
  "Ã": ["A", "tilde"],
  "Ä": ["A", "umlaut"],
  "Å": ["A", "ring"],
  "Ā": ["A", "macron"],
  "Ă": ["A", "breve"],
  "Ą": ["A", "ogonek"],
  "Ç": ["C", "cedilla"],
  "Ć": ["C", "acute"],
  "Ĉ": ["C", "circumflex"],
  "Ċ": ["C", "dot"],
  "Č": ["C", "caron"],
  "Ď": ["D", "caron"],
  "È": ["E", "grave"],
  "É": ["E", "acute"],
  "Ê": ["E", "circumflex"],
  "Ë": ["E", "umlaut"],
  "Ē": ["E", "macron"],
  "Ĕ": ["E", "breve"],
  "Ė": ["E", "dot"],
  "Ę": ["E", "ogonek"],
  "Ě": ["E", "caron"],
  "Ĝ": ["G", "circumflex"],
  "Ğ": ["G", "breve"],
  "Ġ": ["G", "dot"],
  "Ģ": ["G", "comma-below"],
  "Ĥ": ["H", "circumflex"],
  "Ì": ["I", "grave"],
  "Í": ["I", "acute"],
  "Î": ["I", "circumflex"],
  "Ï": ["I", "umlaut"],
  "Ĩ": ["I", "tilde"],
  "Ī": ["I", "macron"],
  "Ĭ": ["I", "breve"],
  "Į": ["I", "ogonek"],
  "İ": ["I", "dot"],
  "Ĵ": ["J", "circumflex"],
  "Ķ": ["K", "comma-below"],
  "Ĺ": ["L", "acute"],
  "Ļ": ["L", "comma-below"],
  "Ľ": ["L", "caron-side"],
  "Ñ": ["N", "tilde"],
  "Ń": ["N", "acute"],
  "Ņ": ["N", "comma-below"],
  "Ň": ["N", "caron"],
  "Ò": ["O", "grave"],
  "Ó": ["O", "acute"],
  "Ô": ["O", "circumflex"],
  "Õ": ["O", "tilde"],
  "Ö": ["O", "umlaut"],
  "Ō": ["O", "macron"],
  "Ŏ": ["O", "breve"],
  "Ő": ["O", "double-acute"],
  "Ŕ": ["R", "acute"],
  "Ŗ": ["R", "comma-below"],
  "Ř": ["R", "caron"],
  "Ś": ["S", "acute"],
  "Ŝ": ["S", "circumflex"],
  "Ş": ["S", "cedilla"],
  "Š": ["S", "caron"],
  "Ţ": ["T", "cedilla"],
  "Ť": ["T", "caron"],
  "Ù": ["U", "grave"],
  "Ú": ["U", "acute"],
  "Û": ["U", "circumflex"],
  "Ü": ["U", "umlaut"],
  "Ũ": ["U", "tilde"],
  "Ū": ["U", "macron"],
  "Ŭ": ["U", "breve"],
  "Ů": ["U", "ring"],
  "Ű": ["U", "double-acute"],
  "Ų": ["U", "ogonek"],
  "Ŵ": ["W", "circumflex"],
  "Ý": ["Y", "acute"],
  "Ŷ": ["Y", "circumflex"],
  "Ÿ": ["Y", "umlaut"],
  "Ź": ["Z", "acute"],
  "Ż": ["Z", "dot"],
  "Ž": ["Z", "caron"],

  // Lowercase Western, Central, Northern, Eastern European & Turkish
  // (accented lowercase i uses dotless "ı" so the dot never collides with diacritics)
  "à": ["a", "grave"],
  "á": ["a", "acute"],
  "â": ["a", "circumflex"],
  "ã": ["a", "tilde"],
  "ä": ["a", "umlaut"],
  "å": ["a", "ring"],
  "ā": ["a", "macron"],
  "ă": ["a", "breve"],
  "ą": ["a", "ogonek"],
  "ç": ["c", "cedilla"],
  "ć": ["c", "acute"],
  "ĉ": ["c", "circumflex"],
  "ċ": ["c", "dot"],
  "č": ["c", "caron"],
  "ď": ["d", "caron-side"],
  "è": ["e", "grave"],
  "é": ["e", "acute"],
  "ê": ["e", "circumflex"],
  "ë": ["e", "umlaut"],
  "ē": ["e", "macron"],
  "ĕ": ["e", "breve"],
  "ė": ["e", "dot"],
  "ę": ["e", "ogonek"],
  "ě": ["e", "caron"],
  "ĝ": ["g", "circumflex"],
  "ğ": ["g", "breve"],
  "ġ": ["g", "dot"],
  "ģ": ["g", "comma-above"],
  "ĥ": ["h", "circumflex"],
  "ì": ["ı", "grave"],
  "í": ["ı", "acute"],
  "î": ["ı", "circumflex"],
  "ï": ["ı", "umlaut"],
  "ĩ": ["ı", "tilde"],
  "ī": ["ı", "macron"],
  "ĭ": ["ı", "breve"],
  "į": ["i", "ogonek"],
  "ĵ": ["j", "circumflex"],
  "ķ": ["k", "comma-below"],
  "ĺ": ["l", "acute"],
  "ļ": ["l", "comma-below"],
  "ľ": ["l", "caron-side"],
  "ñ": ["n", "tilde"],
  "ń": ["n", "acute"],
  "ņ": ["n", "comma-below"],
  "ň": ["n", "caron"],
  "ò": ["o", "grave"],
  "ó": ["o", "acute"],
  "ô": ["o", "circumflex"],
  "õ": ["o", "tilde"],
  "ö": ["o", "umlaut"],
  "ō": ["o", "macron"],
  "ŏ": ["o", "breve"],
  "ő": ["o", "double-acute"],
  "ŕ": ["r", "acute"],
  "ŗ": ["r", "comma-below"],
  "ř": ["r", "caron"],
  "ś": ["s", "acute"],
  "ŝ": ["s", "circumflex"],
  "ş": ["s", "cedilla"],
  "š": ["s", "caron"],
  "ţ": ["t", "cedilla"],
  "ť": ["t", "caron-side"],
  "ù": ["u", "grave"],
  "ú": ["u", "acute"],
  "û": ["u", "circumflex"],
  "ü": ["u", "umlaut"],
  "ũ": ["u", "tilde"],
  "ū": ["u", "macron"],
  "ŭ": ["u", "breve"],
  "ů": ["u", "ring"],
  "ű": ["u", "double-acute"],
  "ų": ["u", "ogonek"],
  "ŵ": ["w", "circumflex"],
  "ý": ["y", "acute"],
  "ŷ": ["y", "circumflex"],
  "ÿ": ["y", "umlaut"],
  "ź": ["z", "acute"],
  "ż": ["z", "dot"],
  "ž": ["z", "caron"]
});
