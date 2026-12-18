# Black Montana — ana oyun döngüsü: durum, hareket, nişan/ateş, enfekte yapay zekâsı, etkileşimler, kayıt.
extends Node3D

const WEAPONS := {
	"rifle": {"mag_max": 8, "dmg": 40.0, "rate": 0.42, "range": 26.0, "pellets": 1, "spread": 0.0, "reload": 1.6, "snd": "rifle"},
	"shotgun": {"mag_max": 4, "dmg": 22.0, "rate": 0.95, "range": 11.0, "pellets": 7, "spread": 0.16, "reload": 2.2, "snd": "shotgun"},
}
const P_SPEED := 4.4
const P_RUN := 6.2
const I_SPEED := 4.3
const I_WALK := 1.1
const CAM_OFF := Vector3(7.6, 12.6, 7.6)
const DROPS := {"guard": [{"ammo": "rifle", "n": 4}, {"credits": 10}], "cia": [{"ammo": "rifle", "n": 6}, {"credits": 20}], "office": [{"credits": 15}], "tech": [{"item": "scrap"}], "sci": []}

var TILE := 2.0
var INSIDE_Z := 0.0
var G := {}
var mode := "menu"
var world: World
var player: Rig
var cam: Camera3D
var flashlight: SpotLight3D
var muzzle: OmniLight3D
var glow: OmniLight3D
var aim_mesh: MeshInstance3D
var fx_mesh: MeshInstance3D
var ui: UI
var near_act = null
var cam_zoom := 1.0
var cam_lead := Vector3.ZERO
var aim_point := Vector3.ZERO
var fade_t := 0.0
var map_t := 0.0
var act_t := 0.0
var step_t := 0.0
var tracers: Array = []
var blood_mat: StandardMaterial3D
var blood_tex: Texture2D
var auto_shot := ""

func _ready() -> void:
	TILE = Game.TILE
	INSIDE_Z = 13 * TILE - 0.5
	ui = UI.new()
	ui.main = self
	add_child(ui)
	var args := OS.get_cmdline_user_args()
	for a in args:
		if a.begins_with("--shot="): auto_shot = a.substr(7)
	Sfx.set_volume(Game.settings.vol / 100.0)
	if auto_shot != "":
		_auto_shot.call_deferred()
		return
	to_menu()

# ------------------------------------------------------------ durum
func fresh_state() -> Dictionary:
	var s: Dictionary = Game.D.START
	return {
		"p": {"x": s.x * TILE, "z": s.y * TILE, "hp": 100.0, "inf": 0.0, "dir": [0.0, -1.0], "weapon": "rifle",
			"w": {"rifle": {"mag": 8, "res": 16, "owned": true}, "shotgun": {"mag": 0, "res": 0, "owned": false}},
			"bag": ["bandage", "bandage", "vaccine", null, null, null, null, null], "quick": ["bandage", "vaccine"],
			"keys": [], "docs": [], "coll": [], "credits": 0, "battery": 100.0, "light": true, "reload_t": 0.0, "fire_cd": 0.0},
		"depot": _nulls(16),
		"f": {"power": false, "open": {}, "unlocked": {}, "loot": {}, "said": {}, "kills": 0, "dead": {}, "corpse_loot": {}, "rest_at": -999.0, "ended": false},
		"time": 0.0, "seen": [],
	}

func _nulls(n: int) -> Array:
	var a := []
	a.resize(n)
	return a

func start_game(save) -> void:
	_clear_world()
	G = fresh_state() if save == null else save.duplicate(true)
	G.p.merge({"reload_t": 0.0, "fire_cd": 0.0}, false)
	world = World.new()
	add_child(world)
	world.build(Game.settings.quality)
	var hi: bool = Game.settings.quality != "low"
	player = Rig.new()
	add_child(player)
	player.setup_player(hi)
	flashlight = SpotLight3D.new()
	flashlight.light_color = Color(1, 0.95, 0.84)
	flashlight.spot_range = 26.0; flashlight.spot_angle = 30.0; flashlight.spot_angle_attenuation = 1.2; flashlight.spot_attenuation = 0.8
	flashlight.light_energy = 0.0
	flashlight.shadow_enabled = hi
	flashlight.light_volumetric_fog_energy = 1.2
	flashlight.position = Vector3(0.15, 1.3, -0.3)
	flashlight.rotation.x = -0.12
	player.add_child(flashlight)
	muzzle = OmniLight3D.new()
	muzzle.light_color = Color(1, 0.75, 0.44); muzzle.omni_range = 10.0; muzzle.light_energy = 0.0
	muzzle.position = Vector3(0.1, 1.36, -1.25)
	player.add_child(muzzle)
	glow = OmniLight3D.new()
	glow.light_color = Color(0.54, 0.63, 0.75); glow.light_energy = 0.5; glow.omni_range = 6.0
	glow.position = Vector3(0, 2.4, 0)
	player.add_child(glow)
	cam = Camera3D.new()
	cam.fov = 36.0; cam.near = 0.5; cam.far = 140.0
	add_child(cam)
	cam.make_current()
	# nişan çizgisi ve izler
	var lm := StandardMaterial3D.new()
	lm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	lm.vertex_color_use_as_albedo = true
	lm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	lm.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	aim_mesh = MeshInstance3D.new(); aim_mesh.mesh = ImmediateMesh.new(); aim_mesh.material_override = lm
	aim_mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(aim_mesh)
	fx_mesh = MeshInstance3D.new(); fx_mesh.mesh = ImmediateMesh.new(); fx_mesh.material_override = lm
	fx_mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(fx_mesh)
	_blood_setup()
	# kapı / kilit / arama / elektrik durumları
	for k in world.doors:
		var d: Dictionary = world.doors[k]
		if G.f.unlocked.has(k): d.locked = false; _color_unlocked(d)
		if G.f.open.has(k): open_door(d, true)
	for s in Game.D.SEARCH:
		if G.f.loot.has(s.id) and G.f.loot[s.id].size() == 0: _hide_ring(s.id)
	if G.f.power: power_on(true)
	# enfekteler
	G.inf = []
	var i := 0
	for d in Game.D.INFECTED:
		var e := {"id": d.id, "look": d.look, "idle": d.idle, "x": d.x * TILE, "z": d.y * TILE, "hp": 100.0, "state": "idle",
			"dead": G.f.dead.has(d.id), "seed": randf() * 10.0, "speed_now": 0.0, "bite": 0.0, "lunge": 0.0, "path": null, "path_t": 0.0,
			"lost_t": 0.0, "wander": null, "wander_t": 0.0, "mutter_t": 3.0 + randf() * 6.0, "facing": randf() * TAU, "hesitated": false, "hes": 0.0, "hit_t": 0.0, "fall": 0.0}
		if e.dead:
			var dd: Dictionary = G.f.dead[d.id]
			dd.z = min(dd.z, INSIDE_Z)
			e.x = dd.x; e.z = dd.z; e.fall = 1.0
		var m := Rig.new()
		m.setup(d.look, hi)
		m.position = Vector3(e.x, 0, e.z)
		m.rotation.y = e.facing
		add_child(m)
		e.mesh = m
		if e.dead:
			m.anim_infected(e, 1.0, 0.0)
			blood_pool(e.x, e.z, 1.1)
		G.inf.append(e)
		i += 1
	G.fx = {"bubbles": {}, "seen": {}, "chasing": 0, "said_after_t": 0.0, "drip_t": 2.0, "scream_t": 30.0, "hurt_t": -99.0, "low_t": -99.0,
		"ammo_msg_t": 0.0, "muzzle_t": 0.0, "last_kill_t": -99.0, "in_safe": false}
	for v in G.get("seen", []): G.fx.seen[int(v)] = true
	G.erase("seen")
	player.position = Vector3(G.p.x, 0, G.p.z)
	mode = "play"
	ui.show_game(true)
	Input.mouse_mode = Input.MOUSE_MODE_HIDDEN
	if save == null:
		get_tree().create_timer(0.9).timeout.connect(func(): say(Game.line("start")))

func _clear_world() -> void:
	for n in get_children():
		if n != ui: n.queue_free()
	world = null
	tracers.clear()

func serialize() -> Dictionary:
	var s := {"p": G.p.duplicate(true), "depot": G.depot.duplicate(), "f": G.f.duplicate(true), "time": G.time}
	s.seen = G.fx.seen.keys()
	return s

func save_game() -> void:
	if G.is_empty(): return
	Game.store_save(serialize())
	ui.toast(Game.t("saved"))

# ------------------------------------------------------------ kapılar / elektrik
func open_door(d: Dictionary, silent := false) -> void:
	d.open = true
	G.f.open["%d,%d" % [d.x, d.y]] = true
	var m: MeshInstance3D = d.mesh
	if silent:
		m.visible = false
	else:
		var tw := create_tween()
		var off := Vector3(0, 0, TILE * 0.95) if d.vertical else Vector3(TILE * 0.95, 0, 0)
		tw.tween_property(m, "position", m.position + off, 0.35).set_trans(Tween.TRANS_QUAD)
		tw.tween_callback(func(): m.visible = false)
		Sfx.play("door")
	if d.led: d.led.visible = false

func _color_unlocked(d: Dictionary) -> void:
	if d.led:
		var lm: StandardMaterial3D = d.led.material_override
		lm.emission = Color(0.13, 1, 0.33)
		for c in d.led.get_children(): c.light_color = Color(0.2, 1, 0.4)
	var mm: StandardMaterial3D = d.mesh.material_override
	mm.albedo_color = Color(0.42, 0.48, 0.5)

func power_on(silent := false) -> void:
	G.f.power = true
	for r in world.room_lights:
		r.light.light_energy = 4.0 if r.get("alarm", false) else 6.0
	var pm: StandardMaterial3D = world.elev_panel.material_override
	pm.emission = Color(0.13, 1, 0.33); pm.emission_energy_multiplier = 2.0
	world.env.ambient_light_energy = 0.55
	if not silent:
		Sfx.play("power")
		say(Game.line("power"))

func _hide_ring(id: String) -> void:
	if world.search_meshes.has(id): world.search_meshes[id].ring.visible = false

# ------------------------------------------------------------ konuşma
func say(line, dur := 4.0) -> void:
	if line == null or G.is_empty(): return
	ui.bubble("player", Game.L(line), dur)

func say_once(key: String, dur := 4.0) -> void:
	if G.f.said.has(key): return
	G.f.said[key] = 1
	say(Game.line(key), dur)

func later(t: float, f: Callable) -> void:
	get_tree().create_timer(t).timeout.connect(f)

# ------------------------------------------------------------ hasar
func hurt_player(hp: float, inf: float, from) -> void:
	G.p.hp = max(0.0, G.p.hp - hp)
	G.p.inf = min(100.0, G.p.inf + inf)
	G.fx.hurt_t = G.time
	Sfx.play("bite")
	later(0.12, func(): Sfx.play("hurt"))
	ui.hurt_flash()
	if from != null:
		var dx: float = G.p.x - from.x; var dz: float = G.p.z - from.z
		var d: float = max(0.001, sqrt(dx * dx + dz * dz))
		var r := world.move_circle(G.p.x, G.p.z, dx / d * 0.5, dz / d * 0.5, 0.38)
		G.p.x = r.x; G.p.z = r.y
	blood_burst(G.p.x, 1.1, G.p.z, 10)
	if G.p.hp <= 0.0 or G.p.inf >= 100.0: die(G.p.inf >= 100.0)

func die(by_inf: bool) -> void:
	mode = "dead"
	ui.show_game(false)
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	ui.death(by_inf, Game.has_save())

# ------------------------------------------------------------ kan (yalnızca tesis içinde)
func _blood_setup() -> void:
	var gr := Gradient.new()
	gr.set_color(0, Color(0.32, 0.02, 0.02, 0.95)); gr.set_color(1, Color(0.2, 0.0, 0.0, 0.0))
	gr.add_point(0.6, Color(0.28, 0.01, 0.01, 0.85))
	var gt := GradientTexture2D.new()
	gt.gradient = gr; gt.fill = GradientTexture2D.FILL_RADIAL
	gt.fill_from = Vector2(0.5, 0.5); gt.fill_to = Vector2(1.0, 0.5); gt.width = 128; gt.height = 128
	blood_tex = gt
	blood_mat = StandardMaterial3D.new()
	blood_mat.albedo_color = Color(0.5, 0.03, 0.03)
	blood_mat.roughness = 0.3

func blood_pool(x: float, z: float, r: float) -> void:
	if z > 13 * TILE: return
	var d := Decal.new()
	d.texture_albedo = blood_tex
	var s := r * (0.7 + randf() * 0.5) * 2.0
	d.size = Vector3(s * (0.7 + randf() * 0.6), 0.6, s)
	d.position = Vector3(x + (randf() - 0.5) * 0.3, 0.1, z + (randf() - 0.5) * 0.3)
	d.rotation.y = randf() * TAU
	d.cull_mask = 1
	world.add_child(d)

func blood_burst(x: float, y: float, z: float, n: int) -> void:
	if z > 13 * TILE: return
	var p := CPUParticles3D.new()
	p.one_shot = true; p.emitting = true; p.amount = n; p.lifetime = 0.8; p.explosiveness = 0.95
	var sm := SphereMesh.new(); sm.radius = 0.03; sm.height = 0.06; sm.radial_segments = 6; sm.rings = 3
	sm.material = blood_mat
	p.mesh = sm
	p.direction = Vector3(0, 1, 0); p.spread = 70.0
	p.initial_velocity_min = 1.5; p.initial_velocity_max = 3.5
	p.gravity = Vector3(0, -9, 0)
	p.scale_amount_min = 0.6; p.scale_amount_max = 1.5
	p.position = Vector3(x, y, z)
	world.add_child(p)
	get_tree().create_timer(1.2).timeout.connect(p.queue_free)
	if randf() < 0.6: blood_pool(x, z, 0.25)

# ------------------------------------------------------------ nişan ve ateş
func mouse_aim_point() -> Vector3:
	var mp := get_viewport().get_mouse_position()
	var o := cam.project_ray_origin(mp)
	var dv := cam.project_ray_normal(mp)
	if abs(dv.y) < 0.0001: return Vector3(G.p.x, 1.1, G.p.z)
	var t := (1.1 - o.y) / dv.y
	return o + dv * t

func current_aim() -> Vector2:
	var dx: float = G.p.dir[0]; var dz: float = G.p.dir[1]
	var best = null
	var best_a := 0.06
	for e in G.inf:
		if e.dead: continue
		var ex: float = e.x - G.p.x; var ez: float = e.z - G.p.z
		var d := sqrt(ex * ex + ez * ez)
		if d > 22.0 or d < 0.1: continue
		var a := acos(clamp((ex * dx + ez * dz) / d, -1.0, 1.0))
		if a < best_a and world.line_of_sight(G.p.x, G.p.z, e.x, e.z):
			best_a = a; best = Vector2(ex / d, ez / d)
	if best != null:
		var v: Vector2 = (Vector2(dx, dz) * 0.4 + best * 0.6).normalized()
		return v
	return Vector2(dx, dz)

func fire() -> void:
	var w: Dictionary = G.p.w[G.p.weapon]
	var W0: Dictionary = WEAPONS[G.p.weapon]
	if G.p.reload_t > 0.0 or G.p.fire_cd > 0.0: return
	if w.mag <= 0:
		if G.time - G.fx.ammo_msg_t > 1.2:
			Sfx.play("empty"); G.fx.ammo_msg_t = G.time
			if w.res <= 0: ui.toast(Game.t("noAmmo"))
		if w.res > 0: reload()
		return
	w.mag -= 1
	G.p.fire_cd = W0.rate
	var a := current_aim()
	Sfx.play(W0.snd, 1.0, 0.95 + randf() * 0.1)
	muzzle.light_energy = 6.0
	player.kick = 1.0
	G.fx.muzzle_t = 0.06
	cam_lead += Vector3(-a.x, 0, -a.y) * 0.25
	var ox: float = G.p.x + a.x * 0.9; var oz: float = G.p.z + a.y * 0.9
	for k in W0.pellets:
		var sp: float = (randf() - 0.5) * 2.0 * W0.spread
		var c := cos(sp); var s := sin(sp)
		var dx := a.x * c - a.y * s; var dz := a.x * s + a.y * c
		var wall_d := world.ray_wall(G.p.x, G.p.z, dx, dz, W0.range)
		var hit = null
		var hit_t := wall_d
		for e in G.inf:
			if e.dead: continue
			var ex: float = e.x - G.p.x; var ez: float = e.z - G.p.z
			var tt := ex * dx + ez * dz
			if tt < 0.0 or tt > hit_t: continue
			var px := ex - dx * tt; var pz := ez - dz * tt
			if px * px + pz * pz < 0.25: hit = e; hit_t = tt
		tracers.append({"a": Vector3(ox, 1.3, oz), "b": Vector3(G.p.x + dx * hit_t, 1.15, G.p.z + dz * hit_t), "t": 0.07})
		if hit != null:
			var fall := 1.0
			if G.p.weapon == "shotgun": fall = max(0.35, 1.0 - max(0.0, hit_t - 5.0) / 8.0)
			damage_infected(hit, W0.dmg * fall)

func reload() -> void:
	var w: Dictionary = G.p.w[G.p.weapon]
	var W0: Dictionary = WEAPONS[G.p.weapon]
	if G.p.reload_t > 0.0 or w.mag >= W0.mag_max or w.res <= 0: return
	G.p.reload_t = W0.reload
	Sfx.play("reload")

func finish_reload() -> void:
	var w: Dictionary = G.p.w[G.p.weapon]
	var n: int = min(WEAPONS[G.p.weapon].mag_max - w.mag, w.res)
	w.mag += n; w.res -= n

func swap_weapon() -> void:
	var order := []
	for k in ["rifle", "shotgun"]:
		if G.p.w[k].owned: order.append(k)
	if order.size() < 2: return
	G.p.weapon = order[(order.find(G.p.weapon) + 1) % order.size()]
	G.p.reload_t = 0.0
	ui.toast(Game.t(G.p.weapon))
	Sfx.play("reload")

func damage_infected(e: Dictionary, dmg: float) -> void:
	e.hp -= dmg
	e.hit_t = 0.18
	Sfx.play("hit")
	blood_burst(e.x, 1.1, e.z, 8)
	if e.state != "chase": alert_infected(e)
	if e.hp <= 0.0: kill_infected(e)

func kill_infected(e: Dictionary) -> void:
	e.dead = true; e.state = "dead"
	G.f.kills += 1
	G.f.dead[e.id] = {"x": e.x, "z": e.z}
	blood_pool(e.x, e.z, 1.1)
	blood_burst(e.x, 0.9, e.z, 16)
	ui.bubble_off(e.id)
	var drops: Array = DROPS.get(e.look, [])
	if drops.size(): G.f.corpse_loot[e.id] = drops.duplicate(true)
	if not G.f.said.has("firstKill"): later(0.9, func(): say_once("firstKill"))
	G.fx.last_kill_t = G.time

# ------------------------------------------------------------ enfekte yapay zekâsı
func alert_infected(e: Dictionary) -> void:
	if e.state == "chase": return
	e.state = "chase"
	e.lost_t = 0.0
	ui.bubble_off(e.id)
	var d := Vector2(e.x - G.p.x, e.z - G.p.z).length()
	Sfx.play("growl", clamp(1.2 - d / 20.0, 0.2, 1.0), 0.85 + randf() * 0.3)
	if randf() < 0.5: Sfx.play("shriek", 0.7)
	if not e.hesitated and d > 5.0 and randf() < 0.25:
		e.hesitated = true; e.hes = 1.1
		ui.bubble(e.id, "...?", 1.2, true)

func update_infected(dt: float) -> void:
	var chasing := 0
	var lit: bool = G.f.power
	var p_out: bool = G.p.z > INSIDE_Z + 0.6
	for e in G.inf:
		var m: Rig = e.mesh
		if e.dead:
			m.anim_infected(e, dt, G.time); continue
		var dx: float = G.p.x - e.x; var dz: float = G.p.z - e.z
		var d := sqrt(dx * dx + dz * dz)
		var sight_r := (15.0 if lit else 11.0) + (3.0 if (G.p.light and G.p.battery > 0) else 0.0)
		var sees := false
		if d < sight_r and not p_out:
			var fa := Vector2(-sin(e.facing), -cos(e.facing))
			var dot: float = (dx * fa.x + dz * fa.y) / max(d, 0.001)
			var in_fov: bool = d < 3.5 or dot > -0.2 or e.state == "chase"
			if (in_fov and e.idle != "huddle") or d < 4.0:
				sees = world.line_of_sight(e.x, e.z, G.p.x, G.p.z)
		if sees and e.state != "chase": alert_infected(e)
		var mx := 0.0; var mz := 0.0; var sp := 0.0
		if e.state == "chase":
			chasing += 1
			if e.hes > 0.0:
				e.hes -= dt; e.speed_now = 0.0
				face_to(e, dx, dz, dt)
				m.rotation.y = e.facing
				m.anim_infected(e, dt, G.time)
				continue
			if sees:
				e.lost_t = 0.0; e.path = null
				mx = dx / d; mz = dz / d
			else:
				e.lost_t += dt
				e.path_t -= dt
				if e.path == null or e.path_t <= 0.0:
					e.path = world.find_path(int(floor(e.x / TILE)), int(floor(e.z / TILE)), int(floor(G.p.x / TILE)), int(floor(G.p.z / TILE)))
					e.path_t = 0.7
					if e.path != null and e.path.size(): e.path.pop_front()
				if e.path != null and e.path.size():
					var tp: Vector2i = e.path[0]
					var door = world.doors.get("%d,%d" % [tp.x, tp.y])
					if door != null and not door.open and not door.locked: open_door(door)
					var wx: float = tp.x * TILE + TILE / 2 - e.x; var wz: float = tp.y * TILE + TILE / 2 - e.z
					var wd := sqrt(wx * wx + wz * wz)
					if wd < 0.4: e.path.pop_front()
					else: mx = wx / wd; mz = wz / wd
				if e.lost_t > (3.0 if p_out else 8.0):
					e.state = "idle"; e.idle = "wander"; e.path = null
			sp = I_SPEED
			e.bite -= dt
			if d < 2.4 and sees: e.lunge = 0.3
			if e.lunge > 0.0:
				e.lunge -= dt; sp *= 1.25
			if d < 1.05 and e.bite <= 0.0:
				e.bite = 1.3
				hurt_player(14.0, 10.0, e)
				if mode != "play": return
			if d < 0.85: sp = 0.0
		else:
			if e.idle == "wander":
				e.wander_t -= dt
				if e.wander == null or e.wander_t <= 0.0:
					var ang := randf() * TAU
					e.wander = Vector2(e.x + cos(ang) * 3.0, e.z + sin(ang) * 3.0)
					e.wander_t = 3.0 + randf() * 4.0
				var wx: float = e.wander.x - e.x; var wz: float = e.wander.y - e.z
				var wd := sqrt(wx * wx + wz * wz)
				if wd > 0.3:
					mx = wx / wd; mz = wz / wd; sp = I_WALK
			if d < 10.0:
				e.mutter_t -= dt
				if e.mutter_t <= 0.0:
					e.mutter_t = 7.0 + randf() * 6.0
					var mu: Array = Game.S.MUTTER
					ui.bubble(e.id, Game.L(mu[randi() % mu.size()]), 2.6, true)
		for o in G.inf:
			if o == e or o.dead: continue
			var ox: float = e.x - o.x; var oz: float = e.z - o.z
			var od := sqrt(ox * ox + oz * oz)
			if od < 0.8 and od > 0.001:
				mx += ox / od * 0.6; mz += oz / od * 0.6
		var ml := sqrt(mx * mx + mz * mz)
		if ml > 0.01 and sp > 0.0:
			var bx: float = e.x; var bz: float = e.z
			var r := world.move_circle(e.x, e.z, mx / ml * sp * dt, mz / ml * sp * dt, 0.35)
			e.x = r.x; e.z = r.y
			if e.z > INSIDE_Z:
				e.z = INSIDE_Z
				if e.state == "idle": e.wander_t = 0.0
			e.speed_now = Vector2(e.x - bx, e.z - bz).length() / dt
			if e.state == "idle" and e.speed_now < 0.2: e.wander_t = 0.0
			var chase_see: bool = e.state == "chase" and sees
			face_to(e, dx if chase_see else mx, dz if chase_see else mz, dt)
		else:
			e.speed_now = 0.0
		m.position = Vector3(e.x, 0, e.z)
		m.rotation.y = e.facing
		m.anim_infected(e, dt, G.time)
	if G.fx.chasing > 0 and chasing == 0 and G.time - G.fx.last_kill_t < 3.0:
		if G.f.said.has("firstKill") and randf() < 0.6 and G.time - G.fx.said_after_t > 20.0:
			G.fx.said_after_t = G.time
			var after: Array = Game.line("after")
			var ln = after[randi() % after.size()]
			later(1.5, func(): say(ln))
	G.fx.chasing = chasing

func face_to(e: Dictionary, dx: float, dz: float, dt: float) -> void:
	var target := atan2(-dx, -dz)
	e.facing += wrapf(target - e.facing, -PI, PI) * min(1.0, dt * 10.0)

# ------------------------------------------------------------ etkileşimler
func find_interaction():
	var px: float = G.p.x; var pz: float = G.p.z
	var best = null
	var bd := 1e9
	for k in world.doors:
		var d: Dictionary = world.doors[k]
		if d.open: continue
		var dd := Vector2(d.x * TILE + 1 - px, d.y * TILE + 1 - pz).length()
		if dd < 2.0 and dd < bd: bd = dd; best = {"type": "door", "door": d, "key": k}
	for s in Game.D.SEARCH:
		if G.f.loot.has(s.id) and G.f.loot[s.id].size() == 0: continue
		var dd := Vector2(s.x * TILE - px, s.y * TILE - pz).length() - 0.2
		if dd < 1.8 and dd < bd: bd = dd; best = {"type": "search", "s": s}
	for e in G.inf:
		if not e.dead or not G.f.corpse_loot.has(e.id) or G.f.corpse_loot[e.id].size() == 0: continue
		var dd := Vector2(e.x - px, e.z - pz).length()
		if dd < 1.8 and dd < bd: bd = dd; best = {"type": "corpse", "e": e}
	for it in Game.D.INTERACT:
		var dd := Vector2(it.x * TILE - px, it.y * TILE - pz).length()
		if dd < 2.3 and dd < bd: bd = dd; best = {"type": it.type, "it": it}
	return best

func act_label(a):
	if a == null: return null
	if a.type == "door":
		var d: Dictionary = a.door
		if not d.locked: return [Game.t("act_open"), false]
		if d.lock.has("code"): return [Game.t("act_keypad"), true]
		var kn := Game.L(Game.D.KEYS[d.lock.key].name)
		if G.p.keys.has(d.lock.key): return [Game.t("act_open") + " — " + kn, false]
		return [Game.t("act_locked") + " — " + kn, true]
	if a.type == "search":
		return [Game.t("act_read" if a.s.kind == "recorder" else "act_search") + ": " + Game.L(a.s.name), false]
	if a.type == "corpse": return [Game.t("act_search"), false]
	return [Game.t("act_" + a.type), false]

func do_action() -> void:
	var a = near_act
	if a == null or mode != "play": return
	match a.type:
		"door":
			var d: Dictionary = a.door
			if not d.locked: open_door(d); return
			if d.lock.has("code"):
				open_modal()
				ui.keypad(func(code: String) -> bool:
					if code == d.lock.code:
						unlock(d); close_modal(); return true
					Sfx.play("locked"); return false, close_modal)
				return
			if d.lock.has("key") and G.p.keys.has(d.lock.key): unlock(d); return
			Sfx.play("locked"); ui.toast(Game.t("needRed"))
		"search": open_loot(a.s.id, Game.L(a.s.name), a.s.loot, a.s.get("line", ""))
		"corpse": open_loot("corpse:" + a.e.id, Game.t("act_search"), null, "")
		"generator":
			if G.f.power: return
			if G.p.keys.has("fuse"):
				G.p.keys.erase("fuse"); ui.toast(Game.t("fuseIn")); power_on(); save_game()
			else:
				Sfx.play("locked"); ui.toast(Game.t("needFuse"))
		"elevator":
			if not G.f.power:
				Sfx.play("locked"); ui.toast(Game.t("needPower")); return
			G.f.ended = true
			save_game()
			say(Game.line("elevator"), 3.0)
			Sfx.play("elevator")
			mode = "end"
			later(2.6, func():
				ui.show_game(false)
				Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
				ui.end_screen({"kills": G.f.kills, "docs": G.p.docs.size(), "total_docs": Game.D.DOCS.size(), "coll": G.p.coll.size()}))
		"terminal":
			open_modal()
			ui.terminal(func():
				close_modal()
				if G.f.get("asked_survivors", false): later(0.6, func(): say_once("lied")), func(): G.f.asked_survivors = true)
		"depot":
			open_modal(); ui.depot(close_modal)
		"bed":
			if G.time - G.f.rest_at < 60.0: ui.toast(Game.t("rested")); return
			G.f.rest_at = G.time
			G.p.hp = min(100.0, G.p.hp + 30.0)
			ui.toast(Game.t("rested"))
			save_game()

func unlock(d: Dictionary) -> void:
	d.locked = false
	G.f.unlocked["%d,%d" % [d.x, d.y]] = true
	_color_unlocked(d)
	Sfx.play("beep")
	ui.toast(Game.t("unlocked"))
	open_door(d)

func open_loot(id: String, title: String, base, line: String) -> void:
	if not G.f.loot.has(id):
		if id.begins_with("corpse:"):
			G.f.loot[id] = G.f.corpse_loot.get(id.substr(7), [])
		else:
			G.f.loot[id] = base.duplicate(true)
	if line != "": say_once(line)
	open_modal()
	ui.loot(title, G.f.loot[id], take_loot, func():
		if G.f.loot[id].size() == 0:
			if id.begins_with("corpse:"): G.f.corpse_loot[id.substr(7)] = []
			else: _hide_ring(id)
		close_modal())

func take_loot(x: Dictionary) -> bool:
	var p: Dictionary = G.p
	if x.has("item"):
		var i: int = p.bag.find(null)
		if i < 0: ui.toast(Game.t("bagFull")); return false
		p.bag[i] = x.item
		ui.toast("%s: %s" % [Game.t("picked"), Game.L(Game.D.ITEMS[x.item].name)])
	elif x.has("ammo"):
		p.w[x.ammo].res += int(x.n)
		ui.toast("+%d %s" % [int(x.n), Game.t("rifleAmmo" if x.ammo == "rifle" else "shells")])
	elif x.has("credits"):
		p.credits += int(x.credits)
		ui.toast("+%d %s" % [int(x.credits), Game.t("credit")])
	elif x.has("doc"):
		if not p.docs.has(x.doc): p.docs.append(x.doc)
		ui.toast(Game.L(Game.D.DOCS[x.doc].title))
	elif x.has("key"):
		if not p.keys.has(x.key): p.keys.append(x.key)
		ui.toast(Game.L(Game.D.KEYS[x.key].name))
		if x.key == "redcard":
			later(0.4, func(): say_once("card"))
			later(0.1, save_game)
	elif x.has("coll"):
		if not p.coll.has(x.coll): p.coll.append(x.coll)
		var c: Dictionary = Game.D.COLL_ITEMS[x.coll]
		ui.toast("%s: %s" % [Game.L(Game.D.COLLECTIONS[c.set].name), Game.L(c.name)])
	elif x.has("weapon"):
		p.w[x.weapon].owned = true
		ui.toast(Game.t("weaponFound"))
	Sfx.play("pick")
	return true

func use_item(slot: int) -> bool:
	var p: Dictionary = G.p
	var id = p.bag[slot]
	if id == null: return false
	match id:
		"bandage", "firstaid":
			if p.hp >= 100.0: ui.toast(Game.t("cantUse")); return false
			p.hp = min(100.0, p.hp + (35.0 if id == "bandage" else 80.0))
			ui.toast(Game.t("healed"))
		"vaccine":
			if p.inf <= 0.0: ui.toast(Game.t("cantUse")); return false
			p.inf = max(0.0, p.inf - 40.0)
			ui.toast(Game.t("vaccinated"))
		"battery":
			if p.battery >= 99.0: ui.toast(Game.t("cantUse")); return false
			p.battery = 100.0
			ui.toast(Game.t("batteryIn"))
		"scrap": ui.toast(Game.t("scrapInfo")); return false
		"watch": ui.toast(Game.t("treasureInfo")); return false
	p.bag[slot] = null
	Sfx.play("pick")
	return true

func use_quick(i: int) -> void:
	var slot: int = G.p.bag.find(G.p.quick[i])
	if slot < 0: ui.toast(Game.t("empty")); return
	use_item(slot)

# ------------------------------------------------------------ modallar
func open_modal() -> void:
	mode = "modal"
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE

func close_modal() -> void:
	ui.close()
	if not G.is_empty() and not G.f.ended and G.p.hp > 0.0:
		mode = "play"
		Input.mouse_mode = Input.MOUSE_MODE_HIDDEN

func pause() -> void:
	if mode != "play": return
	open_modal(); ui.pause_menu()

func to_menu() -> void:
	mode = "menu"
	_clear_world()
	G = {}
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	ui.show_game(false)
	ui.close()
	_menu_backdrop()
	ui.menu(Game.has_save())

func _menu_backdrop() -> void:
	# menünün arkasında yavaşça dönen tesis girişi
	world = World.new()
	add_child(world)
	world.build(Game.settings.quality)
	cam = Camera3D.new(); cam.fov = 40.0; cam.far = 140.0
	add_child(cam); cam.make_current()
	cam.position = Vector3(38, 6.5, 44)
	cam.look_at(Vector3(28, 1.5, 28))
	var body := Rig.new(); add_child(body); body.setup_player(true)
	body.position = Vector3(30, 0, 34); body.rotation.y = 0.3
	body.anim_player(1.0, 0.0, 0.0)

func new_game() -> void:
	ui.briefing(func():
		ui.close(); Game.delete_save(); start_game(null))

func continue_game() -> void:
	var s = Game.load_save()
	if s == null: return
	ui.close()
	start_game(s)

func from_save() -> void:
	ui.close()
	var s = Game.load_save()
	if s != null: start_game(s)
	else: to_menu()

# ------------------------------------------------------------ girdi
func _unhandled_input(ev: InputEvent) -> void:
	if mode == "play":
		if ev.is_action_pressed("reload"): reload()
		elif ev.is_action_pressed("swap"): swap_weapon()
		elif ev.is_action_pressed("light"):
			G.p.light = not G.p.light; Sfx.play("beep", 0.5)
		elif ev.is_action_pressed("act"): do_action()
		elif ev.is_action_pressed("quick1"): use_quick(0)
		elif ev.is_action_pressed("quick2"): use_quick(1)
		elif ev.is_action_pressed("bag"):
			open_modal(); ui.bag()
		elif ev.is_action_pressed("pause"): pause()
		elif ev is InputEventMouseButton and ev.pressed:
			if ev.button_index == MOUSE_BUTTON_WHEEL_UP: cam_zoom = max(0.75, cam_zoom - 0.05)
			elif ev.button_index == MOUSE_BUTTON_WHEEL_DOWN: cam_zoom = min(1.35, cam_zoom + 0.05)
	elif mode == "modal":
		if ev.is_action_pressed("pause") or (ev.is_action_pressed("bag") and ui.current == "bag"):
			ui.back()
			get_viewport().set_input_as_handled()

# ------------------------------------------------------------ döngü
func _process(delta: float) -> void:
	var dt: float = min(0.05, delta)
	if world == null or G.is_empty():
		if mode == "menu" and cam != null:
			var tt := Time.get_ticks_msec() / 1000.0
			cam.position = Vector3(30 + sin(tt * 0.05) * 10.0, 6.5, 44 + cos(tt * 0.05) * 3.0)
			cam.look_at(Vector3(28, 1.5, 30))
		return
	if mode == "play": update(dt)
	elif mode == "end": G.time += dt
	_draw_fx(dt)
	update_camera(dt)
	ui.update_bubbles(G, cam, player)

func update(dt: float) -> void:
	G.time += dt
	var p: Dictionary = G.p
	var firing := Input.is_action_pressed("fire")
	var aiming := Input.is_action_pressed("aim") or firing
	# hareket: ekran yönüne göre (W = ekranda yukarı)
	var mv := Input.get_vector("move_left", "move_right", "move_up", "move_down")
	var jl := Vector2(Input.get_joy_axis(0, JOY_AXIS_LEFT_X), Input.get_joy_axis(0, JOY_AXIS_LEFT_Y))
	if jl.length() > 0.2: mv = jl
	var ml: float = min(1.0, mv.length())
	var running: bool = Input.is_action_pressed("run") and not aiming
	if ml > 0.05:
		var k := sqrt(0.5)
		var sx := mv.x / mv.length(); var sy := -mv.y / mv.length()
		var wx := sx * k + sy * -k
		var wz := sx * -k + sy * -k
		var sp := (P_RUN if running else P_SPEED) * ml * (0.6 if firing else 1.0)
		var r := world.move_circle(p.x, p.z, wx * sp * dt, wz * sp * dt, 0.38)
		p.x = r.x; p.z = r.y
		step_t -= dt * (1.4 if running else 1.0)
		if step_t <= 0.0:
			step_t = 0.36
			Sfx.play("step", 0.35, 0.9 + randf() * 0.2)
	# nişan: fare her zaman bakış yönünü belirler (oyun kolunda sağ çubuk)
	var jr := Vector2(Input.get_joy_axis(0, JOY_AXIS_RIGHT_X), Input.get_joy_axis(0, JOY_AXIS_RIGHT_Y))
	if jr.length() > 0.3:
		var k2 := sqrt(0.5)
		var sx2 := jr.x; var sy2 := -jr.y
		var v := Vector2(sx2 * k2 + sy2 * -k2, sx2 * -k2 + sy2 * -k2).normalized()
		p.dir = [v.x, v.y]
	elif Game.settings.mouse_aim:
		aim_point = mouse_aim_point()
		var v := Vector2(aim_point.x - p.x, aim_point.z - p.z)
		if v.length() > 0.3:
			v = v.normalized(); p.dir = [v.x, v.y]
	elif ml > 0.05:
		pass
	p.fire_cd = max(0.0, p.fire_cd - dt)
	if p.reload_t > 0.0:
		p.reload_t -= dt
		if p.reload_t <= 0.0:
			p.reload_t = 0.0; finish_reload()
	if firing: fire()
	_aim_line(aiming)
	player.position = Vector3(p.x, 0, p.z)
	player.rotation.y = atan2(-p.dir[0], -p.dir[1])
	player.anim_player(dt, G.time, ml if ml > 0.05 else 0.0)
	# fener
	if p.light and p.battery > 0.0:
		p.battery = max(0.0, p.battery - dt * 100.0 / 260.0)
		flashlight.light_energy = 8.0 * (0.6 + randf() * 0.4) if p.battery < 12.0 else 10.0
	else:
		flashlight.light_energy = 0.0
	if G.fx.muzzle_t > 0.0:
		G.fx.muzzle_t -= dt
		if G.fx.muzzle_t <= 0.0: muzzle.light_energy = 0.0
	update_infected(dt)
	if mode != "play": return
	if G.time - G.fx.hurt_t > 6.0 and p.hp < 30.0: p.hp = min(30.0, p.hp + dt * 2.0)
	if p.hp < 30.0 and G.time - G.fx.low_t > 60.0:
		G.fx.low_t = G.time; say(Game.line("lowHp"))
	if p.inf >= 50.0: say_once("infHigh")
	var tx := int(floor(p.x / TILE)); var ty := int(floor(p.z / TILE))
	for z in Game.D.ZONES:
		if tx >= z.x0 and tx <= z.x1 and ty >= z.y0 and ty <= z.y1:
			if z.id == "gen" and G.f.power: continue
			if z.has("line"): say_once(z.line)
			if z.get("safe", false) and not G.fx.in_safe:
				G.fx.in_safe = true; save_game()
			if z.id == "building" and not G.f.said.has("cp1"):
				G.f.said.cp1 = 1; save_game()
		elif z.get("safe", false):
			G.fx.in_safe = false
	var outdoor: bool = world.tile_at(tx, ty) == "," or ty >= 14
	Sfx.set_ambience(outdoor, G.f.power)
	world.snow.position = Vector3(p.x, 5.0, p.z)
	world.snow.emitting = ty >= 12
	if not outdoor:
		G.fx.drip_t -= dt
		if G.fx.drip_t <= 0.0:
			G.fx.drip_t = 2.0 + randf() * 5.0; Sfx.play("drip", 0.5, 0.8 + randf() * 0.4)
	G.fx.scream_t -= dt
	if G.fx.scream_t <= 0.0:
		G.fx.scream_t = 40.0 + randf() * 40.0; Sfx.play("scream", 0.4)
	if G.f.power:
		for r in world.room_lights:
			if r.flicker: r.light.light_energy = 0.6 if randf() < 0.06 else 6.0
			if r.get("alarm", false): r.light.light_energy = 2.5 + sin(G.time * 6.0) * 2.0
	world.booth_light.light_energy = 0.3 if randf() < 0.04 else 1.8
	fade_t -= dt
	if fade_t <= 0.0:
		fade_t = 0.12
		_fade_walls()
	act_t -= dt
	if act_t <= 0.0:
		act_t = 0.15
		near_act = find_interaction()
		ui.set_act(act_label(near_act))
	map_t -= dt
	if map_t <= 0.0:
		map_t = 0.25
		for y in range(ty - 4, ty + 5):
			for x in range(tx - 4, tx + 5):
				if x >= 0 and y >= 0 and x < world.W and y < world.H: G.fx.seen[y * world.W + x] = true
		ui.minimap_update(tx, ty)
	ui.hud(WEAPONS)

var fade_mats := {}
func _fade_walls() -> void:
	for w in world.walls:
		var node: GeometryInstance3D = w.node
		var dx: float = w.x - G.p.x; var dz: float = w.z - G.p.z
		var s := dx + dz; var dd: float = abs(dx - dz)
		var fade := s > 0.6 and s < 10.0 and dd < 3.4
		if fade:
			if not w.has("mat"): w.mat = node.material_override
			if not fade_mats.has(w.mat):
				var fm: StandardMaterial3D = w.mat.duplicate()
				fm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_DEPTH_PRE_PASS
				fm.albedo_color.a = 0.18
				fade_mats[w.mat] = fm
			node.material_override = fade_mats[w.mat]
			node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
			if w.cap: w.cap.visible = false
		elif w.has("mat"):
			node.material_override = w.mat
			if w.cap: w.cap.visible = true

func _aim_line(on: bool) -> void:
	var im: ImmediateMesh = aim_mesh.mesh
	im.clear_surfaces()
	if not on: return
	var a := Vector2(G.p.dir[0], G.p.dir[1])
	var dist := world.ray_wall(G.p.x, G.p.z, a.x, a.y, WEAPONS[G.p.weapon].range)
	im.surface_begin(Mesh.PRIMITIVE_LINES)
	im.surface_set_color(Color(1, 0.2, 0.12, 0.7))
	im.surface_add_vertex(Vector3(G.p.x + a.x * 0.9, 1.33, G.p.z + a.y * 0.9))
	im.surface_set_color(Color(1, 0.2, 0.12, 0.05))
	im.surface_add_vertex(Vector3(G.p.x + a.x * dist, 1.2, G.p.z + a.y * dist))
	im.surface_end()

func _draw_fx(dt: float) -> void:
	var im: ImmediateMesh = fx_mesh.mesh
	im.clear_surfaces()
	for i in range(tracers.size() - 1, -1, -1):
		tracers[i].t -= dt
		if tracers[i].t <= 0.0: tracers.remove_at(i)
	if tracers.is_empty(): return
	im.surface_begin(Mesh.PRIMITIVE_LINES)
	for tr in tracers:
		var al: float = clamp(tr.t / 0.07, 0.0, 1.0)
		im.surface_set_color(Color(1, 0.85, 0.55, al))
		im.surface_add_vertex(tr.a)
		im.surface_set_color(Color(1, 0.7, 0.4, al * 0.4))
		im.surface_add_vertex(tr.b)
	im.surface_end()

func update_camera(dt: float) -> void:
	var p: Dictionary = G.p
	var target := Vector3(p.x, 0.8, p.z)
	# fareye doğru hafif kayma: önünü daha çok gör
	var lead := Vector3.ZERO
	if Game.settings.mouse_aim and mode == "play":
		var v := Vector3(aim_point.x - p.x, 0, aim_point.z - p.z)
		lead = v.limit_length(6.0) * 0.28
	cam_lead = cam_lead.lerp(lead, min(1.0, dt * 4.0))
	cam.position = target + cam_lead + CAM_OFF * cam_zoom
	cam.look_at(target + cam_lead)

# ------------------------------------------------------------ test için otomatik ekran görüntüsü
func _auto_shot() -> void:
	# --shot=dosya.png [x z [kare]] : oyunu başlatıp belirtilen noktada görüntü alır
	var args := OS.get_cmdline_user_args()
	var nums := []
	for a in args:
		if a.is_valid_float(): nums.append(float(a))
	for q in ["low", "high", "ultra"]:
		if args.has(q): Game.settings.quality = q
	var frames := 90
	for a in args:
		if a.begins_with("f="): frames = int(a.substr(2))
	if args.has("menu"):
		to_menu()
		for i in frames: await get_tree().process_frame
		get_viewport().get_texture().get_image().save_png(auto_shot)
		get_tree().quit()
		return
	start_game(null)
	if args.has("nomsg"): G.f.said = {"start": 1, "building": 1, "corpse": 1}
	if nums.size() >= 2:
		G.p.x = nums[0]; G.p.z = nums[1]
	if args.has("power"): power_on(true)
	if args.has("chase"):
		for e in G.inf: if not e.dead: alert_infected(e)
	if args.has("fire"):
		G.p.dir = [-0.7, -0.7]
	if args.has("bag"):
		open_modal(); ui.bag(0)
	for i in frames:
		await get_tree().process_frame
		if args.has("fire") and i % 20 == 5:
			G.p.fire_cd = 0.0; fire()
	get_viewport().get_texture().get_image().save_png(auto_shot)
	get_tree().quit()
