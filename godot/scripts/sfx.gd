# Kodla üretilen sesler: silahlar, enfekteler, kapılar, ortam (rüzgar, uğultu).
extends Node

const RATE := 22050
var bank := {}
var pool: Array[AudioStreamPlayer] = []
var wind: AudioStreamPlayer
var hum: AudioStreamPlayer
var wind_target := -80.0
var hum_target := -80.0

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	var bus := AudioServer.get_bus_index("Master")
	AudioServer.add_bus_effect(bus, AudioEffectReverb.new(), 0)
	var rv: AudioEffectReverb = AudioServer.get_bus_effect(bus, 0)
	rv.room_size = 0.6; rv.wet = 0.12; rv.dry = 1.0
	for i in 16:
		var p := AudioStreamPlayer.new()
		add_child(p); pool.append(p)
	_build()
	wind = _loop(_mk_wind()); hum = _loop(_mk_hum())
	set_volume(Game.settings.vol / 100.0)

func set_volume(v: float) -> void:
	AudioServer.set_bus_volume_db(0, linear_to_db(max(v, 0.0001)))

func set_ambience(outdoor: bool, powered: bool) -> void:
	wind_target = linear_to_db(0.5 if outdoor else 0.12)
	hum_target = -80.0 if outdoor else linear_to_db(0.35 if powered else 0.12)

func _process(dt: float) -> void:
	wind.volume_db = lerp(wind.volume_db, wind_target, min(1.0, dt * 1.5))
	hum.volume_db = lerp(hum.volume_db, hum_target, min(1.0, dt * 1.5))

func play(name: String, gain := 1.0, pitch := 1.0) -> void:
	if not bank.has(name):
		return
	for p in pool:
		if not p.playing:
			p.stream = bank[name]
			p.volume_db = linear_to_db(max(gain, 0.0001))
			p.pitch_scale = pitch
			p.play()
			return

func _loop(data: PackedFloat32Array) -> AudioStreamPlayer:
	var p := AudioStreamPlayer.new()
	var s := _wav(data)
	s.loop_mode = AudioStreamWAV.LOOP_FORWARD
	s.loop_end = data.size()
	p.stream = s
	p.volume_db = -80.0
	add_child(p); p.play()
	return p

# ---------- sentez
func _wav(d: PackedFloat32Array) -> AudioStreamWAV:
	var b := PackedByteArray(); b.resize(d.size() * 2)
	for i in d.size():
		b.encode_s16(i * 2, int(clamp(d[i], -1.0, 1.0) * 32000.0))
	var s := AudioStreamWAV.new()
	s.format = AudioStreamWAV.FORMAT_16_BITS
	s.mix_rate = RATE
	s.data = b
	return s

func _buf(dur: float) -> PackedFloat32Array:
	var d := PackedFloat32Array(); d.resize(int(dur * RATE)); return d

# gürültü: tür lp/hp/bp, sönümlü zarf
func _noise(d: PackedFloat32Array, dur: float, kind: String, freq: float, gain: float, at := 0.0, freq_end := -1.0) -> void:
	var n := int(dur * RATE); var o := int(at * RATE)
	var lp := 0.0; var lp2 := 0.0
	for i in n:
		if o + i >= d.size(): break
		var f := freq if freq_end < 0 else lerp(freq, freq_end, float(i) / n)
		var a: float = clamp(TAU * f / RATE, 0.0, 1.0)
		var x := randf() * 2.0 - 1.0
		lp += a * (x - lp)
		lp2 += a * (lp - lp2)
		var y := lp
		if kind == "hp": y = x - lp
		elif kind == "bp": y = (lp - lp2) * 3.0
		var env := pow(0.0001, float(i) / n)
		d[o + i] += y * gain * env

func _tone(d: PackedFloat32Array, wave: String, f0: float, f1: float, dur: float, gain: float, at := 0.0) -> void:
	var n := int(dur * RATE); var o := int(at * RATE); var ph := 0.0
	for i in n:
		if o + i >= d.size(): break
		var k := float(i) / n
		var f := f0 * pow(max(f1, 20.0) / f0, k)
		ph += f / RATE
		var p := fmod(ph, 1.0)
		var v := sin(TAU * p)
		if wave == "square": v = 1.0 if p < 0.5 else -1.0
		elif wave == "saw": v = 2.0 * p - 1.0
		elif wave == "tri": v = 4.0 * abs(p - 0.5) - 1.0
		var env: float = min(1.0, float(i) / (0.02 * RATE)) * pow(0.0001, k)
		d[o + i] += v * gain * env

func _mk(dur: float, f: Callable) -> AudioStreamWAV:
	var d := _buf(dur); f.call(d); return _wav(d)

func _build() -> void:
	bank.rifle = _mk(0.5, func(d): _noise(d, 0.35, "lp", 1800, 0.9); _tone(d, "square", 140, 40, 0.18, 0.3))
	bank.shotgun = _mk(0.7, func(d): _noise(d, 0.6, "lp", 1200, 1.0); _tone(d, "square", 90, 30, 0.3, 0.45))
	bank.empty = _mk(0.08, func(d): _tone(d, "square", 900, 700, 0.05, 0.15))
	bank.reload = _mk(0.35, func(d): _tone(d, "square", 300, 200, 0.06, 0.15); _tone(d, "square", 500, 400, 0.06, 0.15, 0.25))
	bank.hit = _mk(0.15, func(d): _noise(d, 0.12, "bp", 600, 0.6))
	bank.growl = _mk(0.9, func(d): _tone(d, "saw", 130, 70, 0.8, 0.35); _noise(d, 0.8, "bp", 700, 0.25))
	bank.shriek = _mk(0.55, func(d): _tone(d, "saw", 600, 1400, 0.4, 0.22); _noise(d, 0.5, "hp", 1500, 0.3))
	bank.bite = _mk(0.3, func(d): _noise(d, 0.25, "bp", 900, 0.8); _tone(d, "saw", 200, 60, 0.25, 0.3))
	bank.hurt = _mk(0.35, func(d): _tone(d, "tri", 220, 120, 0.3, 0.3))
	bank.door = _mk(0.55, func(d): _noise(d, 0.5, "lp", 300, 0.5); _tone(d, "sine", 80, 50, 0.4, 0.2))
	bank.locked = _mk(0.3, func(d): _tone(d, "square", 160, 150, 0.12, 0.2); _tone(d, "square", 120, 110, 0.12, 0.2, 0.15))
	bank.beep = _mk(0.06, func(d): _tone(d, "square", 1200, 1200, 0.05, 0.1))
	bank.pick = _mk(0.1, func(d): _tone(d, "sine", 700, 900, 0.08, 0.15))
	bank.power = _mk(1.6, func(d): _tone(d, "saw", 40, 120, 1.5, 0.3); _noise(d, 1.2, "lp", 500, 0.3))
	bank.drip = _mk(0.14, func(d): _tone(d, "sine", 1700, 600, 0.12, 0.08))
	bank.scream = _mk(2.3, func(d): _noise(d, 2.2, "bp", 900, 0.12, 0.0, 1600))
	bank.elevator = _mk(4.1, func(d): _tone(d, "saw", 50, 35, 4.0, 0.25); _noise(d, 4.0, "lp", 250, 0.25))
	bank.step = _mk(0.12, func(d): _noise(d, 0.1, "lp", 500, 0.25))

func _mk_wind() -> PackedFloat32Array:
	var d := _buf(6.0); var lp := 0.0; var lp2 := 0.0
	for i in d.size():
		var tt := float(i) / RATE
		var f := 400.0 + 250.0 * sin(TAU * tt / 6.0 * 0.8)
		var a := TAU * f / RATE
		lp += a * (randf() * 2.0 - 1.0 - lp); lp2 += a * (lp - lp2)
		d[i] = (lp - lp2) * 1.6
	# döngü sınırında yumuşak geçiş
	var fade := int(0.3 * RATE)
	for i in fade:
		var k := float(i) / fade
		d[i] = d[i] * k + d[d.size() - fade + i] * (1.0 - k)
	return d

func _mk_hum() -> PackedFloat32Array:
	var d := _buf(2.0); var lp := 0.0
	for i in d.size():
		var p := fmod(55.0 * i / RATE, 1.0)
		lp += 0.04 * ((2.0 * p - 1.0) - lp)
		d[i] = lp * 0.8
	return d
