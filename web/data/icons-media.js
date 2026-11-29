(window.IRIS_ICON_SETS = window.IRIS_ICON_SETS || {})["Media & Audio"] = ({
  "play": { l: "Play", t: "start begin triangle media resume", s: [
    ["f", [30,20],[30,80],[82,50],"z"]
  ] },
  "stop": { l: "Stop", t: "halt end square media quit", s: [
    ["r", 20,20,60,60,1]
  ] },
  "pause": { l: "Pause", t: "hold wait bars media halt", s: [
    ["r", 28,22,14,56,1],
    ["r", 58,22,14,56,1]
  ] },
  "forward": { l: "Forward", t: "next skip advance chevron media", s: [
    ["s", [16,26],[44,50],[16,74]],
    ["s", [48,26],[76,50],[48,74]]
  ] },
  "backward": { l: "Backward", t: "rewind previous back reverse media", s: [
    ["s", [84,26],[56,50],[84,74]],
    ["s", [52,26],[24,50],[52,74]]
  ] },
  "step-forward": { l: "Step Forward", t: "next skip track end media", s: [
    ["f", [14,24],[14,76],[50,50],"z"],
    ["r", 72,22,8,56,1]
  ] },
  "step-backward": { l: "Step Backward", t: "previous back prior start media", s: [
    ["f", [86,24],[86,76],[50,50],"z"],
    ["r", 20,22,8,56,1]
  ] },
  "fast-forward": { l: "Fast Forward", t: "speed skip seek double media", s: [
    ["f", [12,24],[12,76],[46,50],"z"],
    ["f", [50,24],[50,76],[84,50],"z"]
  ] },
  "record": { l: "Record", t: "capture circle dot rec button", s: [
    ["c", 50,50,30,0],
    ["c", 50,50,14,1]
  ] },
  "eject": { l: "Eject", t: "unload remove up triangle media", s: [
    ["f", [50,22],[80,58],[20,58],"z"],
    ["r", 20,68,60,10,1]
  ] },
  "volume-high": { l: "Volume High", t: "sound loud speaker audio max", s: [
    ["s", [18,40],[30,40],[48,26],[48,74],[30,60],[18,60],"z"],
    ["s", ["arc",48,50,16,16,-50,50]],
    ["s", ["arc",48,50,28,28,-50,50]]
  ] },
  "volume-low": { l: "Volume Low", t: "quiet soft sound lower audio", s: [
    ["s", [18,40],[30,40],[48,26],[48,74],[30,60],[18,60],"z"],
    ["s", ["arc",48,50,16,16,-50,50]]
  ] },
  "volume-off": { l: "Volume Off", t: "mute silent sound cross none", s: [
    ["s", [18,40],[30,40],[48,26],[48,74],[30,60],[18,60],"z"],
    ["s", [60,40],[84,62]],
    ["s", [84,40],[60,62]]
  ] },
  "volume-xmark": { l: "Volume Xmark", t: "mute silent audio sound off disabled cross volume-mute", s: [
    ["s", [18,40],[30,40],[48,26],[48,74],[30,60],[18,60],"z"],
    ["s", [62,40],[82,60]],
    ["s", [82,40],[62,60]]
  ] },
  "film": { l: "Film", t: "movie cinema video strip reel", s: [
    ["r", 16,22,68,56,0],
    ["s", [30,22],[30,78]],
    ["s", [70,22],[70,78]]
  ] },
  "video": { l: "Video", t: "camera movie record clip film", s: [
    ["r", 12,30,52,40,0],
    ["s", [64,44],[84,32],[84,68],[64,56],"z"]
  ] },
  "tv": { l: "TV", t: "television screen monitor broadcast display", s: [
    ["r", 14,22,72,50,0],
    ["s", [34,84],[66,84]],
    ["s", [50,72],[50,84]]
  ] },
  "radio": { l: "Radio", t: "wireless broadcast receiver antenna fm", s: [
    ["s", [30,34],[66,12]],
    ["r", 14,34,72,48,0],
    ["c", 36,60,12,0],
    ["s", [56,48],[76,48]],
    ["c", 68,62,4,1]
  ] },
  "microphone-lines": { l: "Microphone Lines", t: "mic record voice recording audio", s: [
    ["r", 38,14,24,42,0],
    ["s", ["arc",50,44,28,28,0,180]],
    ["s", [50,72],[50,84]],
    ["s", [36,84],[64,84]]
  ] },
  "podcast": { l: "Podcast", t: "broadcast show audio mic episode", s: [
    ["r", 40,18,20,34,0],
    ["s", ["arc",50,40,24,24,0,180]],
    ["s", [50,64],[50,80]],
    ["s", [38,80],[62,80]],
    ["s", ["arc",50,36,38,38,-40,40]],
    ["s", ["arc",50,36,38,38,140,220]]
  ] },
  "speaker": { l: "Speaker", t: "loudspeaker audio sound box woofer", s: [
    ["r", 30,14,40,72,0],
    ["c", 50,62,12,0],
    ["c", 50,32,5,1]
  ] },
  "music-note": { l: "Music Note", t: "song melody tune sound quaver", s: [
    ["s", [46,72],[46,20],[80,28]],
    ["c", 36,72,10,1]
  ] },
  "music-notes": { l: "Music Notes", t: "songs melody tunes beamed quavers music", s: [
    ["s", [42,72],[42,22],[78,14],[78,60]],
    ["c", 32,72,9,1],
    ["c", 68,60,9,1]
  ] },
  "headphones-simple": { l: "Headphones", t: "music listen earphones audio cans", s: [
    ["s", ["arc",50,52,32,32,180,360]],
    ["r", 12,50,18,30,1],
    ["r", 70,50,18,30,1]
  ] },
  "guitar": { l: "Guitar", t: "music instrument strings acoustic string", s: [
    ["c", 38,62,18,0],
    ["c", 56,44,12,0],
    ["s", [64,36],[84,14]],
    ["c", 34,62,4,1]
  ] },
  "drum": { l: "Drum", t: "percussion beat snare drums kit", s: [
    ["s", ["arc",50,34,30,10,0,360]],
    ["s", [20,34],[20,70],["arc",50,70,30,10,180,0],[80,70],[80,34]],
    ["s", [24,12],[44,32]],
    ["s", [76,12],[56,32]]
  ] },
  "piano-keys": { l: "Piano Keys", t: "keyboard keys music instrument synth", s: [
    ["r", 14,26,72,56,0],
    ["r", 28,26,10,32,1],
    ["r", 56,26,10,32,1],
    ["s", [47,58],[47,82]],
    ["s", [75,58],[75,82]]
  ] },
  "vinyl": { l: "Vinyl", t: "record lp album disc turntable", s: [
    ["c", 50,50,36,0],
    ["s", ["arc",50,50,22,22,200,300]],
    ["c", 50,50,9,1]
  ] },
  "compact-disc": { l: "Compact Disc", t: "cd disc optical music rom", s: [
    ["c", 50,50,36,0],
    ["c", 50,50,10,0],
    ["s", ["arc",50,50,24,24,200,260]]
  ] },
  "clapperboard": { l: "Clapperboard", t: "film clapper movie slate scene action", s: [
    ["r", 14,40,72,44,0],
    ["s", [14,40],[20,20],[84,20],[78,40],"z"],
    ["s", [38,22],[46,38]],
    ["s", [60,22],[68,38]]
  ] },
  "camera-retro": { l: "Camera Retro", t: "photo camera vintage picture snapshot", s: [
    ["r", 12,30,76,50,0],
    ["s", [30,30],[36,20],[64,20],[70,30]],
    ["c", 50,55,15,0],
    ["c", 50,55,5,1]
  ] },
  "photo-film": { l: "Photo Film", t: "film photo picture slide frame gallery", s: [
    ["r", 12,20,76,60,0],
    ["c", 34,40,7,1],
    ["s", [22,68],[42,50],[54,62],[62,54],[78,68]]
  ] },
  "signal-stream": { l: "Signal Stream", t: "wave signal data stream frequency", s: [
    ["s", [12,50],[26,50],[34,28],[46,72],[56,28],[66,72],[74,50],[86,50]]
  ] },
  "sliders": { l: "Sliders", t: "mixer controls levels faders adjust", s: [
    ["s", [14,28],[86,28]],
    ["s", [14,50],[86,50]],
    ["s", [14,72],[86,72]],
    ["c", 32,28,9,1],
    ["c", 66,50,9,1],
    ["c", 42,72,9,1]
  ] },
  "equalizer": { l: "Equalizer", t: "eq bars levels spectrum audio graph", s: [
    ["r", 16,48,10,32,1],
    ["r", 34,30,10,50,1],
    ["r", 52,18,10,62,1],
    ["r", 70,40,10,40,1]
  ] },
  "metronome": { l: "Metronome", t: "tempo beat timing bpm music click", s: [
    ["s", [28,84],[44,18],[56,18],[72,84],"z"],
    ["s", [50,64],[66,34]],
    ["c", 66,34,5,1]
  ] },
  "closed-captioning": { l: "Closed Captioning", t: "cc subtitles captions text accessibility", s: [
    ["r", 12,20,76,60,0],
    ["s", ["arc",36,50,13,13,45,315]],
    ["s", ["arc",64,50,13,13,45,315]]
  ] },
  "play-circle": { l: "Play Circle", t: "start begin round video media", s: [
    ["c", 50,50,36,0],
    ["f", [42,34],[68,50],[42,66],"z"]
  ] },
  "pause-circle": { l: "Pause Circle", t: "hold wait round media halt", s: [
    ["c", 50,50,36,0],
    ["r", 40,35,7,30,1],
    ["r", 53,35,7,30,1]
  ] },
  "repeat-track": { l: "Repeat Track", t: "loop again replay cycle track", s: [
    ["s", [30,36],[70,36],["arc",70,50,14,14,270,90]],
    ["s", [70,64],[30,64],["arc",30,50,14,14,90,270]],
    ["f", [62,28],[80,36],[62,44],"z"],
    ["c", 50,50,5,1]
  ] },
  "shuffle-track": { l: "Shuffle Track", t: "random shuffle mix crossed arrows order", s: [
    ["s", [16,30],[34,30],[66,70],[84,70]],
    ["s", [16,70],[34,70],[66,30],[84,30]],
    ["f", [72,62],[86,70],[72,78],"z"],
    ["f", [72,22],[86,30],[72,38],"z"]
  ] }
});
