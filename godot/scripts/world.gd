# Haritadan 3D dünyayı kurar ve ızgara tabanlı çarpışma / görüş / yol bulmayı sağlar.
class_name World
extends Node3D

const SOLID := ["#", "R", "F"]
var MAP: Array
var W := 0
var H := 0
var TILE := 2.0

var doors := {}          # "x,y" -> {x,y,mesh,open,locked,lock,vertical,led}
var walls: Array = []    # {node, cap, x, z}
var props: Array = []    # {x0,z0,x1,z1}
var search_meshes := {}  # id -> {group, ring}
var room_lights: Array = []
var moon: DirectionalLight3D
var booth_light: OmniLight3D
var elev_panel: MeshInstance3D
var env: Environment
var snow: GPUParticles3D

var rng := RandomNumberGenerator.new()
var hi := true
var models := {}
var texcache := {}

func road_x(z: float) -> float:
	return 30.0 + sin(z * 0.11) * 1.2

func tile_at(x: int, y: int) -> String:
	if x < 0 or y < 0 or x >= W or y >= H:
		return "R"
	return MAP[y][x]

# ------------------------------------------------------------------ yardımcılar
func tex(name: String) -> Texture2D:
	if not texcache.has(name):
		texcache[name] = load("res://assets/tex/%s.webp" % name)
	return texcache[name]

func pbr(set_name: String, scale := 0.5, tint := Color.WHITE, rough := 1.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_texture = tex(set_name + "_Diffuse")
	m.albedo_color = tint
	m.normal_enabled = true
	m.normal_texture = tex(set_name + "_nor_gl")
	m.roughness_texture = tex(set_name + "_Rough")
	m.roughness = rough
	if ResourceLoader.exists("res://assets/tex/%s_AO.webp" % set_name):
		m.ao_enabled = true
		m.ao_texture = tex(set_name + "_AO")
	m.uv1_triplanar = true
	m.uv1_world_triplanar = true
	m.uv1_scale = Vector3.ONE * scale
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	return m

func flat(c: Color, rough := 0.8, metal := 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c; m.roughness = rough; m.metallic = metal
	return m

func model(name: String) -> Node3D:
	if not models.has(name):
		models[name] = load("res://assets/models/%s.glb" % name)
	var n: Node3D = models[name].instantiate()
	_shadows(n)
	return n

func _shadows(n: Node) -> void:
	for c in n.get_children():
		_shadows(c)
	if n is GeometryInstance3D:
		n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if hi else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

static func aabb_of(n: Node3D) -> AABB:
	var box := AABB()
	var first := true
	var stack: Array = [n]
	while stack.size():
		var c = stack.pop_back()
		for k in c.get_children():
			stack.append(k)
		if c is VisualInstance3D and c.has_method("get_aabb"):
			var rel: Transform3D = n.global_transform.affine_inverse() * c.global_transform if n.is_inside_tree() else _rel(n, c)
			var b: AABB = rel * c.get_aabb()
			box = b if first else box.merge(b)
			first = false
	return box

static func _rel(root: Node3D, c: Node3D) -> Transform3D:
	var t := Transform3D.IDENTITY
	var n: Node = c
	while n != root and n != null:
		t = (n as Node3D).transform * t
		n = n.get_parent()
	return t

# modeli zemine oturtup verilen taban ölçüsüne sığdırır (sx genişlik, sz derinlik)
func fit(name: String, cx: float, cz: float, w: float, d: float, opt := {}) -> Node3D:
	var o := model(name)
	var holder := Node3D.new()
	holder.add_child(o)
	var b := aabb_of(holder)
	var c := b.get_center()
	o.position = Vector3(-c.x, -b.position.y, -c.z)
	var sx := w / b.size.x
	var sz := d / b.size.z
	if opt.get("stretch", false):
		var sy: float = opt.h / b.size.y if opt.has("h") else (sx + sz) / 2.0
		holder.scale = Vector3(sx, sy, sz)
	elif opt.has("h"):
		holder.scale = Vector3.ONE * (opt.h / b.size.y)
	else:
		holder.scale = Vector3.ONE * min(sx, sz)
	holder.position = Vector3(cx, opt.get("y", 0.0), cz)
	holder.rotation.y = opt.get("ry", 0.0)
	add_child(holder)
	if opt.get("snow", 0.0) > 0.0:
		snow_cap(holder, opt.snow)
	return holder

func place(name: String, x: float, z: float, ry := 0.0, s := 1.0, y := 0.0) -> Node3D:
	var o := model(name)
	o.position = Vector3(x, y, z); o.rotation.y = ry; o.scale = Vector3.ONE * s
	add_child(o)
	return o

# hedef yüksekliğe göre ölçekleyerek yerleştir (birimi belirsiz modeller için)
func place_h(name: String, x: float, z: float, h: float, ry := 0.0, y := 0.0) -> Node3D:
	var o := model(name)
	var holder := Node3D.new(); holder.add_child(o)
	var b := aabb_of(holder)
	var c := b.get_center()
	o.position = Vector3(-c.x, -b.position.y, -c.z)
	holder.scale = Vector3.ONE * (h / b.size.y)
	holder.position = Vector3(x, y, z); holder.rotation.y = ry
	add_child(holder)
	return holder

var snow_cap_mat: StandardMaterial3D
func snow_cap(o: Node3D, k := 0.8) -> void:
	var b := aabb_of(o)
	var m := MeshInstance3D.new()
	var bm := BoxMesh.new(); bm.size = Vector3(b.size.x * o.scale.x * k, 0.05, b.size.z * o.scale.z * k)
	m.mesh = bm
	m.material_override = snow_cap_mat
	m.position = Vector3(0, b.end.y + 0.02 / max(o.scale.y, 0.001), 0)
	m.scale = Vector3(1.0 / o.scale.x, 1.0 / o.scale.y, 1.0 / o.scale.z)
	o.add_child(m)

func first_mesh(name: String) -> Array:
	# [Mesh, Transform3D] çiftleri
	if not models.has(name):
		models[name] = load("res://assets/models/%s.glb" % name)
	var n: Node3D = models[name].instantiate()
	var out: Array = []
	var stack: Array = [[n, Transform3D.IDENTITY]]
	while stack.size():
		var it = stack.pop_back()
		var node: Node3D = it[0]
		var tr: Transform3D = it[1] * node.transform if node != n else Transform3D.IDENTITY
		if node is MeshInstance3D:
			out.append([node.mesh, tr])
		for c in node.get_children():
			if c is Node3D:
				stack.append([c, tr])
	n.free()
	return out

func multi(name: String, xforms: Array, cast := true, mat: Material = null) -> void:
	for pair in first_mesh(name):
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = pair[0]
		mm.instance_count = xforms.size()
		for i in xforms.size():
			mm.set_instance_transform(i, xforms[i] * pair[1])
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = mm
		if mat: mi.material_override = mat
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if (cast and hi) else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(mi)

func xf(x: float, y: float, z: float, ry: float, sx: float, sy := -1.0, sz := -1.0) -> Transform3D:
	if sy < 0: sy = sx
	if sz < 0: sz = sx
	var b := Basis(Vector3.UP, ry).scaled(Vector3(sx, sy, sz))
	return Transform3D(b, Vector3(x, y, z))

func box(size: Vector3, pos: Vector3, mat: Material, cast := true) -> MeshInstance3D:
	var m := MeshInstance3D.new()
	var b := BoxMesh.new(); b.size = size
	m.mesh = b; m.material_override = mat; m.position = pos
	m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if (cast and hi) else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(m)
	return m

# ------------------------------------------------------------------ kurulum
func build(quality: String) -> void:
	hi = quality != "low"
	MAP = Game.D.MAP
	W = MAP[0].length(); H = MAP.size()
	TILE = Game.TILE
	rng.seed = 1234567
	snow_cap_mat = flat(Color(0.86, 0.89, 0.93), 0.95)
	_environment(quality)
	_ground()
	_floors()
	_walls_rocks_fence()
	_doors()
	_props()
	_search()
	_decor()
	_special()
	_lights()
	_snow()

func _environment(quality: String) -> void:
	var we := WorldEnvironment.new()
	env = Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.02, 0.025, 0.035)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color(0.32, 0.38, 0.52)
	env.ambient_light_energy = 0.35
	env.tonemap_mode = Environment.TONE_MAPPER_AGX
	env.tonemap_exposure = 1.1
	env.ssao_enabled = true
	env.ssao_radius = 1.2; env.ssao_intensity = 2.2
	env.ssil_enabled = quality == "ultra"
	env.glow_enabled = true
	env.glow_intensity = 0.6; env.glow_bloom = 0.04; env.glow_hdr_threshold = 1.2
	env.fog_enabled = true
	env.fog_light_color = Color(0.05, 0.06, 0.08)
	env.fog_density = 0.012
	env.fog_sky_affect = 0.0
	env.volumetric_fog_enabled = quality != "low"
	env.volumetric_fog_density = 0.018
	env.volumetric_fog_albedo = Color(0.8, 0.85, 0.95)
	env.volumetric_fog_emission = Color(0.01, 0.012, 0.02)
	env.volumetric_fog_length = 48.0
	env.adjustment_enabled = true
	env.adjustment_saturation = 0.9
	env.adjustment_contrast = 1.05
	we.environment = env
	add_child(we)

# ---- zemin: kar / toprak / karlı asfalt (maske ile karışım, dünya koordinatlı doku)
const GX0 := -40.0
const GZ0 := -30.0
const GS := 140.0
func _ground() -> void:
	var img := Image.create(512, 512, false, Image.FORMAT_RGBA8)
	img.fill(Color(0, 0, 0, 1))
	var acc := PackedFloat32Array(); acc.resize(512 * 512 * 3)
	var blob := func(x: float, z: float, r: float, ch: int, a: float):
		var px := (x - GX0) / GS * 512.0
		var py := (z - GZ0) / GS * 512.0
		var pr := r / GS * 512.0
		for yy in range(int(py - pr), int(py + pr) + 1):
			for xx in range(int(px - pr), int(px + pr) + 1):
				if xx < 0 or yy < 0 or xx >= 512 or yy >= 512: continue
				var dd := Vector2(xx - px, yy - py).length() / pr
				if dd < 1.0:
					acc[(yy * 512 + xx) * 3 + ch] += a * (1.0 - dd)
	for i in 120:
		var z := 28.0 + rng.randf() * 60.0
		blob.call(road_x(z) + (-4.0 if rng.randf() < 0.5 else 4.0) + (rng.randf() - 0.5) * 3.0, z, 1.0 + rng.randf() * 3.0, 0, 0.35)
	for i in 70:
		blob.call(rng.randf() * 70.0 - 5.0, 28.0 + rng.randf() * 50.0, 1.0 + rng.randf() * 3.5, 0, 0.25)
	blob.call(30.0, 31.0, 7.0, 0, 0.85)
	blob.call(10.0, 36.0, 6.0, 0, 0.7)
	blob.call(42.0, 55.0, 5.0, 0, 0.6)
	for i in 500:
		var z := 27.0 + (i / 500.0) * 75.0
		blob.call(road_x(z) + (rng.randf() - 0.5) * 0.8, z, 3.2 + rng.randf() * 0.8, 1, 0.18)
	for off in [-1.1, 1.1, -0.85, 0.85]:
		for i in 400:
			var z := 30.0 + (i / 400.0) * 72.0
			blob.call(road_x(z) + off, z, 0.35, 2, 0.35)
	for yy in 512:
		for xx in 512:
			var k := (yy * 512 + xx) * 3
			img.set_pixel(xx, yy, Color(min(acc[k], 1.0), min(acc[k + 1], 1.0), min(acc[k + 2], 1.0), 1))
	img.generate_mipmaps()
	var mask := ImageTexture.create_from_image(img)
	var sh := ShaderMaterial.new()
	sh.shader = load("res://scripts/ground.gdshader")
	sh.set_shader_parameter("mask", mask)
	sh.set_shader_parameter("origin", Vector2(GX0, GZ0))
	sh.set_shader_parameter("size", GS)
	for p in [["a", "snow_02"], ["b", "snow_03"], ["c", "asphalt_snow"]]:
		sh.set_shader_parameter("tex_" + p[0], tex(p[1] + "_Diffuse"))
		sh.set_shader_parameter("nor_" + p[0], tex(p[1] + "_nor_gl"))
		sh.set_shader_parameter("rough_" + p[0], tex(p[1] + "_Rough"))
	var m := MeshInstance3D.new()
	var pm := PlaneMesh.new(); pm.size = Vector2(GS, GS); pm.subdivide_width = 1; pm.subdivide_depth = 1
	m.mesh = pm
	m.material_override = sh
	m.position = Vector3(GX0 + GS / 2.0, 0, GZ0 + GS / 2.0)
	add_child(m)

# ---- iç zeminler
func _floors() -> void:
	var mats := {
		".": pbr("hangar_concrete_floor", 0.35, Color(0.8, 0.8, 0.78)),
		"S": pbr("dirty_tiles", 0.5, Color(0.75, 0.9, 0.78)),
		"E": pbr("metal_plate", 0.5, Color(0.6, 0.58, 0.5)),
	}
	mats["D"] = mats["."]; mats["K"] = mats["."]
	var groups := {}
	for y in H:
		for x in W:
			var c := tile_at(x, y)
			if mats.has(c):
				var k: String = "." if c in ["D", "K"] else c
				if not groups.has(k): groups[k] = []
				groups[k].append(Vector2(x, y))
	for k in groups:
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		var pm := PlaneMesh.new(); pm.size = Vector2(TILE, TILE)
		mm.mesh = pm
		mm.instance_count = groups[k].size()
		for i in groups[k].size():
			var v: Vector2 = groups[k][i]
			mm.set_instance_transform(i, Transform3D(Basis(), Vector3(v.x * TILE + TILE / 2, 0.02, v.y * TILE + TILE / 2)))
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = mm; mi.material_override = mats[k]
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(mi)

# ---- duvarlar, kayalar, çit
func _walls_rocks_fence() -> void:
	var outer_mat := pbr("concrete_wall_008", 0.4, Color(0.75, 0.78, 0.8))
	var inner_mat := pbr("factory_wall", 0.4, Color(0.85, 0.86, 0.84))
	var top_dark := flat(Color(0.07, 0.075, 0.08), 0.9)
	var wall_mesh := BoxMesh.new(); wall_mesh.size = Vector3(TILE, 2.8, TILE)
	var cap_mesh := BoxMesh.new(); cap_mesh.size = Vector3(TILE + 0.02, 0.06, TILE + 0.02)
	var rock_far: Array = []
	var mounds: Array = []
	# çit dokusu
	var img := Image.create(256, 256, true, Image.FORMAT_RGBA8)
	img.fill(Color(0, 0, 0, 0))
	for i in range(-256, 512, 24):
		for s in 256:
			for w in 3:
				var x1 := i + s + w
				var x2 := i + 256 - s + w
				if x1 >= 0 and x1 < 256: img.set_pixel(x1, s, Color(0.75, 0.78, 0.8, 1))
				if x2 >= 0 and x2 < 256: img.set_pixel(x2, s, Color(0.75, 0.78, 0.8, 1))
	img.generate_mipmaps()
	var chain := StandardMaterial3D.new()
	chain.albedo_texture = ImageTexture.create_from_image(img)
	chain.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_HASH
	chain.cull_mode = BaseMaterial3D.CULL_DISABLED
	chain.metallic = 0.7; chain.roughness = 0.45
	chain.uv1_scale = Vector3(3, 3, 1)
	var post_mat := flat(Color(0.35, 0.37, 0.4), 0.45, 0.8)
	for y in H:
		for x in W:
			var c := tile_at(x, y)
			var cx := x * TILE + TILE / 2.0
			var cz := y * TILE + TILE / 2.0
			if c == "#":
				var outer := y >= 13 or y == 0 or x == 0 or x == W - 1
				var m := MeshInstance3D.new()
				m.mesh = wall_mesh
				m.material_override = outer_mat if outer else inner_mat
				m.position = Vector3(cx, 1.4, cz)
				add_child(m)
				var cap := MeshInstance3D.new()
				cap.mesh = cap_mesh
				cap.material_override = snow_cap_mat if outer else top_dark
				cap.position = Vector3(cx, 2.83, cz)
				add_child(cap)
				walls.append({"node": m, "cap": cap, "x": cx, "z": cz})
			elif c == "R":
				var near := y >= H - 1 or x == W - 1
				if near:
					mounds.append(Vector3(cx + (rng.randf() - 0.5) * 2.5, 0, cz + (rng.randf() - 0.5) * 2.5 + 0.8))
				else:
					for k in 2:
						rock_far.append(xf(cx + (rng.randf() - 0.5) * 1.6, -0.3, cz + (rng.randf() - 0.5) * 1.6, rng.randf() * TAU, 1.0 + rng.randf() * 0.8, 1.0 + rng.randf() * 1.6))
			elif c == "F":
				var pl := MeshInstance3D.new()
				var q := QuadMesh.new(); q.size = Vector2(TILE, 1.9)
				pl.mesh = q; pl.material_override = chain
				pl.position = Vector3(cx, 1.0, cz)
				add_child(pl)
				walls.append({"node": pl, "cap": null, "x": cx, "z": cz})
				var post := MeshInstance3D.new()
				var cy := CylinderMesh.new(); cy.top_radius = 0.045; cy.bottom_radius = 0.05; cy.height = 2.1
				post.mesh = cy; post.material_override = post_mat; post.position = Vector3(x * TILE, 1.05, cz)
				add_child(post)
				var rail := MeshInstance3D.new()
				var rc := CylinderMesh.new(); rc.top_radius = 0.03; rc.bottom_radius = 0.03; rc.height = TILE
				rail.mesh = rc; rail.material_override = post_mat; rail.position = Vector3(cx, 1.98, cz); rail.rotation.z = PI / 2
				add_child(rail)
	# harita dışı dağlık arazi
	for i in 70:
		var side := rng.randf()
		var x: float; var z: float
		if side < 0.45:
			x = -2.0 - rng.randf() * 30.0; z = 26.0 + rng.randf() * 50.0
		elif side < 0.75:
			x = rng.randf() * 80.0 - 10.0; z = 26.0 - rng.randf() * 4.0 - (30.0 if x > 0 and x < 60 else 0.0)
		else:
			x = 62.0 + rng.randf() * 25.0; z = 26.0 + rng.randf() * 50.0
		if x > 60:
			mounds.append(Vector3(x, 0, z))
		else:
			rock_far.append(xf(x, -0.3, z, rng.randf() * TAU, 1.2 + rng.randf() * 1.2, 1.2 + rng.randf() * 2.0))
	for i in 40:
		mounds.append(Vector3(rng.randf() * 70.0 - 5.0, 0, 69.0 + rng.randf() * 18.0))
	# büyük kayalar: üç farklı model
	var groups := [[], [], []]
	for i in rock_far.size():
		groups[i % 3].append(rock_far[i])
	multi("boulder_01", groups[0])
	multi("namaqualand_boulder_02", groups[1])
	multi("namaqualand_boulder_04", groups[2])
	# kar yığınları
	var sm := SphereMesh.new(); sm.radius = 1.0; sm.height = 1.0; sm.is_hemisphere = true; sm.radial_segments = 20; sm.rings = 8
	var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.mesh = sm
	mm.instance_count = mounds.size()
	for i in mounds.size():
		var p: Vector3 = mounds[i]
		mm.set_instance_transform(i, xf(p.x, -0.08, p.z, rng.randf() * TAU, 1.6 + rng.randf() * 1.2, 0.22 + rng.randf() * 0.3, 1.4 + rng.randf() * 1.2))
	var mi := MultiMeshInstance3D.new(); mi.multimesh = mm
	mi.material_override = pbr("snow_02", 0.5, Color(0.92, 0.95, 1.0))
	add_child(mi)
	# dağınık taşlar (dış alan)
	var peb: Array = []
	for i in 60:
		var z := 30.0 + rng.randf() * 36.0
		var x := 3.0 + rng.randf() * 54.0
		if abs(x - road_x(z)) < 4.0 or (z > 45 and z < 49): continue
		peb.append(xf(x, -0.04, z, rng.randf() * TAU, 0.6 + rng.randf() * 1.0, 0.5 + rng.randf() * 0.8))
	var ha := peb.size() / 2
	multi("rock_07", peb.slice(0, ha))
	multi("rock_09", peb.slice(ha))

# ---- kapılar
func _doors() -> void:
	var door_mat := pbr("metal_plate", 0.8, Color(0.42, 0.48, 0.5))
	var frame_mat := flat(Color(0.2, 0.21, 0.22), 0.5, 0.7)
	for y in H:
		for x in W:
			var c := tile_at(x, y)
			if c != "D" and c != "K": continue
			var vertical: bool = tile_at(x, y - 1) in SOLID and tile_at(x, y + 1) in SOLID
			var size := Vector3(0.2, 2.5, TILE) if vertical else Vector3(TILE, 2.5, 0.2)
			var mat: StandardMaterial3D = door_mat
			if c == "K":
				mat = door_mat.duplicate()
				mat.albedo_color = Color(0.55, 0.22, 0.2)
			var pos := Vector3(x * TILE + TILE / 2.0, 1.25, y * TILE + TILE / 2.0)
			var m := box(size, pos, mat)
			box(Vector3(0.3, 0.3, TILE) if vertical else Vector3(TILE, 0.3, 0.3), Vector3(pos.x, 2.65, pos.z), frame_mat)
			var lock = Game.D.LOCKS.get("%d,%d" % [x, y])
			var led: MeshInstance3D = null
			if c == "K":
				var lm := flat(Color(0.2, 0, 0)); lm.emission_enabled = true; lm.emission = Color(1, 0.13, 0.13); lm.emission_energy_multiplier = 3.0
				led = box(Vector3(0.18, 0.26, 0.18), Vector3(pos.x + (0.2 if vertical else 0.7), 1.6, pos.z + (0.7 if vertical else 0.2)), lm, false)
				var ll := OmniLight3D.new(); ll.light_color = Color(1, 0.15, 0.1); ll.light_energy = 0.6; ll.omni_range = 2.0
				led.add_child(ll)
			doors["%d,%d" % [x, y]] = {"x": x, "y": y, "mesh": m, "open": false, "locked": c == "K", "lock": lock, "vertical": vertical, "led": led}

# ---- eşyalar (çarpışma kutuları veriden)
func _props() -> void:
	for p in Game.D.PROPS:
		var px: float = p.x * TILE
		var pz: float = p.y * TILE
		var w: float = p.w * TILE
		var d: float = p.h * TILE
		var outdoor: bool = p.y >= 14
		match p.type:
			"truck": fit("covered_car", px, pz, w, d, {"stretch": true, "h": 2.3, "snow": 0.75})
			"car": fit("covered_car", px, pz, d * 0.95, w * 0.95, {"stretch": true, "h": 1.5, "ry": PI / 2 + 0.25, "snow": 0.7})
			"desk": fit("metal_office_desk", px, pz, w, d, {"stretch": true, "h": 0.8})
			"generator":
				fit("old_military_compressor", px - w * 0.15, pz, w * 0.65, d * 0.9, {"stretch": true, "h": 1.6})
				fit("portable_generator", px + w * 0.33, pz, w * 0.28, d * 0.7)
			"bed": fit("old_bed_frame", px, pz, w, d, {"stretch": true, "h": 0.6})
			"crate": fit("wooden_military_crate" if rng.randf() < 0.5 else "old_military_crate", px, pz, w, d, {"stretch": true, "h": 0.9})
			"barrel":
				fit("Barrel_01", px - 0.25, pz - 0.2, 0.9, 0.9, {"snow": 0.7 if outdoor else 0.0})
				fit("barrel_03", px + 0.45, pz + 0.35, 0.85, 0.85, {"ry": 1.0, "snow": 0.7 if outdoor else 0.0})
		props.append({"x0": px - w / 2, "z0": pz - d / 2, "x1": px + w / 2, "z1": pz + d / 2})

# ---- aranabilir objeler
func _search() -> void:
	var ring_mat := StandardMaterial3D.new()
	ring_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	ring_mat.albedo_color = Color(0.85, 0.66, 0.16, 0.6)
	ring_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	ring_mat.emission_enabled = true
	for s in Game.D.SEARCH:
		var g := Node3D.new()
		g.position = Vector3(s.x * TILE, 0, s.y * TILE)
		add_child(g)
		match s.kind:
			"corpse":
				var body := Rig.new()
				body.setup("nathan", hi)
				body.pose_static_dead(1.0)
				body.rotation.y = 2.4
				g.add_child(body)
			"cabinet":
				var o := model("drawer_cabinet")
				var hold := Node3D.new(); hold.add_child(o); g.add_child(hold)
				var b := aabb_of(hold); var c := b.get_center()
				o.position = Vector3(-c.x, -b.position.y, -c.z)
				hold.scale = Vector3.ONE * (1.8 / b.size.y)
			"crate":
				var o := model("metal_toolbox" if s.y < 14 else "ammo_box")
				var hold := Node3D.new(); hold.add_child(o); g.add_child(hold)
				var b := aabb_of(hold); var c := b.get_center()
				o.position = Vector3(-c.x, -b.position.y, -c.z)
				hold.scale = Vector3.ONE * (0.8 / max(b.size.x, b.size.z))
			"recorder":
				var o := model("vintage_radio_transceiver")
				var hold := Node3D.new(); hold.add_child(o); g.add_child(hold)
				var b := aabb_of(hold); var c := b.get_center()
				o.position = Vector3(-c.x, -b.position.y, -c.z)
				hold.scale = Vector3.ONE * (0.35 / max(b.size.x, b.size.z))
		var ring := MeshInstance3D.new()
		var tm := TorusMesh.new(); tm.inner_radius = 0.48; tm.outer_radius = 0.55; tm.rings = 32
		ring.mesh = tm; ring.material_override = ring_mat
		ring.scale = Vector3(1, 0.05, 1); ring.position.y = 0.05
		ring.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		g.add_child(ring)
		search_meshes[s.id] = {"group": g, "ring": ring}

# ---- süslemeler
func _solid(o: Node3D, pad := 0.0) -> void:
	var b := aabb_of(o)
	var t := o.global_transform if o.is_inside_tree() else o.transform
	var wb: AABB = t * b
	props.append({"x0": wb.position.x - pad, "z0": wb.position.z - pad, "x1": wb.end.x + pad, "z1": wb.end.z + pad})

func _decor() -> void:
	# giriş cephesi
	place_h("security_light", 26.2, 28.2, 0.5, PI, 2.3)
	place_h("security_light", 33.8, 28.2, 0.5, PI, 2.3)
	place_h("exterior_aircon_unit", 12.0, 28.5, 0.9, PI, 0.3)
	place_h("exterior_aircon_unit", 46.0, 28.5, 0.9, PI, 0.3)
	place_h("utility_box_01", 38.6, 28.4, 1.1, PI)
	place_h("utility_box_02", 39.4, 28.4, 1.1, PI)
	place_h("fire_alarm", 24.0, 28.06, 0.3, PI, 1.6)
	_sign()
	# bariyerler (çit kapısının iki yanı)
	_solid(fit("concrete_road_barrier", 24.2, 49.6, 1.8, 0.7, {"ry": 0.15}))
	_solid(fit("concrete_road_barrier", 36.2, 49.4, 1.8, 0.7, {"ry": -0.2}))
	_solid(fit("concrete_road_barrier", 22.0, 44.6, 1.8, 0.7, {"ry": 0.05}))
	_solid(place_h("street_lamp_01", 36.5, 31.5, 4.2, PI), -0.15)
	_solid(place_h("flood_lights", 8.0, 44.5, 3.0, 0.6), -0.3)
	_solid(place_h("fire_hydrant", 44.0, 31.0, 0.8), 0.0)
	# kulübe çevresi
	var t1 := place_h("old_tyre", 16.6, 38.5, 0.7, 0.0, 0.0); t1.rotation.x = PI / 2
	place_h("old_tyre", 3.8, 31.2, 0.7, 1.1)
	place_h("metal_jerrycan", 45.6, 57.6, 0.45, 0.2); place_h("metal_jerrycan", 46.1, 57.1, 0.45, 1.4)
	place_h("propane_tank", 45.9, 51.8, 0.6); place_h("small_lpg_tank" if ResourceLoader.exists("res://assets/models/small_lpg_tank.glb") else "propane_tank", 46.4, 52.3, 0.5)
	_solid(fit("wooden_military_crate", 17.4, 33.4, 1.3, 0.6, {"ry": 0.3, "snow": 0.8}))
	_solid(fit("ammo_box", 18.6, 34.2, 0.7, 0.35, {"ry": 0.9}))
	_solid(fit("old_military_crate", 50.5, 38.5, 1.6, 0.7, {"ry": 1.2, "snow": 0.8}))
	_solid(fit("plastic_crate_01", 49.2, 39.6, 0.7, 0.5, {"ry": 0.4}))
	place_h("portable_searchlight", 19.5, 41.0, 1.2, 2.4)
	place_h("trashbag", 13.8, 31.0, 0.6, 0.4)
	# devrik kütükler, kütükler
	place_h("dead_tree_trunk", 8.0, 62.0, 0.6, 0.6); place_h("dead_tree_trunk_02", 53.0, 44.0, 0.7, 2.2)
	place_h("dead_tree_trunk", 55.0, 63.0, 0.6, 1.2); place_h("tree_stump_01", 4.5, 44.0, 0.7, 1.9)
	place_h("tree_stump_01", 57.0, 34.0, 0.6, 0.5)
	# kuru otlar
	var grass: Array = []
	for i in 260:
		var x := 2.0 + rng.randf() * 56.0
		var z := 29.0 + rng.randf() * 38.0
		if abs(x - road_x(z)) < 3.5: continue
		if x > 5 and x < 16 and z > 31 and z < 40: continue
		grass.append(xf(x, 0, z, rng.randf() * TAU, 0.8 + rng.randf() * 0.9))
	var gm := first_mesh("grass_medium_01")
	if gm.size():
		var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.mesh = gm[0][0]
		mm.instance_count = grass.size()
		for i in grass.size(): mm.set_instance_transform(i, grass[i])
		var mi := MultiMeshInstance3D.new(); mi.multimesh = mm
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(mi)
	# iç mekân dağınıklığı
	place_h("steel_frame_shelves_01", 2.6, 7.3, 1.9, PI / 2)
	place_h("cardboard_box_01", 2.6, 8.9, 0.4, 0.4); place_h("cardboard_box_01", 11.2, 8.6, 0.4, 1.2)
	place_h("binder_notebook", 6.4, 2.8, 0.06, 0.3, 0.8)
	place_h("plastic_monobloc_chair_01", 5.0, 4.4, 0.8, 2.8)
	place_h("metal_trash_can", 9.4, 12.6, 0.8)
	place_h("wheelchair_01", 41.0, 14.0, 0.9, 1.0)
	place_h("WetFloorSign_01", 34.5, 20.5, 0.6, 0.6)
	place_h("korean_fire_extinguisher_01", 17.2, 12.3, 0.5)
	place_h("hand_truck", 38.5, 12.6, 1.1, 0.4)
	place_h("steel_frame_shelves_02", 37.4, 2.6, 1.9, 0.0)
	place_h("cardboard_box_01", 37.2, 4.0, 0.4, 0.2)
	place_h("metal_tool_chest", 55.5, 13.6, 1.0, -PI / 2)
	place_h("tool_cart", 55.0, 21.0, 0.9, 0.3)
	place_h("metal_jerrycan", 56.5, 17.0, 0.45, 0.4); place_h("metal_jerrycan", 56.2, 17.6, 0.45, 1.2)
	place_h("medical_box", 2.6, 21.0, 0.3, 0.0, 0.0)
	place_h("security_camera_01", 28.3, 24.3, 0.35, PI * 0.75, 2.4)
	place_h("security_camera_01", 20.5, 2.3, 0.35, -PI * 0.25, 2.4)
	place_h("modular_industrial_pipes_01", 50.0, 10.3, 2.6, 0.0, 0.0)
	# duvar lambaları (elektrikle yanar)
	for p in [[22.0, 12.3, PI], [36.0, 20.4, 0.0], [7.0, 12.4, PI], [30.0, 4.4, 0.0], [51.0, 22.4, 0.0], [46.0, 2.3, PI]]:
		place_h("industrial_wall_lamp", p[0], p[1], 0.4, p[2], 2.2)

func _sign() -> void:
	var lbl := Label3D.new()
	lbl.text = "IRONWOOD"
	lbl.font_size = 96
	lbl.outline_size = 0
	lbl.modulate = Color(0.78, 0.8, 0.82)
	lbl.pixel_size = 0.006
	lbl.position = Vector3(20.0, 2.25, 28.06)
	lbl.shaded = true
	add_child(lbl)
	var sub := Label3D.new()
	sub.text = "NORTHLINE PHARMACEUTICALS  ·  RESTRICTED AREA"
	sub.font_size = 32; sub.outline_size = 0
	sub.modulate = Color(0.55, 0.58, 0.6)
	sub.pixel_size = 0.006
	sub.position = Vector3(20.0, 1.85, 28.06)
	sub.shaded = true
	add_child(sub)
	box(Vector3(4.6, 1.0, 0.05), Vector3(20.0, 2.1, 28.03), flat(Color(0.1, 0.12, 0.14), 0.6), false)

func _special() -> void:
	var green := flat(Color(0.05, 0.2, 0.05)); green.emission_enabled = true; green.emission = Color(0.13, 1, 0.33); green.emission_energy_multiplier = 3.0
	box(Vector3(0.5, 0.25, 0.25), Vector3(3 * TILE + 1.7, 2.4, 10 * TILE + 1.2), green, false)
	var term := flat(Color(0.1, 0.12, 0.12), 0.4, 0.3); term.emission_enabled = true; term.emission = Color(0.05, 0.4, 0.15); term.emission_energy_multiplier = 0.8
	box(Vector3(0.9, 1.3, 0.5), Vector3(1.6 * TILE, 0.65, 11.2 * TILE), term)
	var dep := model("drawer_cabinet")
	var h := Node3D.new(); h.add_child(dep); add_child(h)
	var b := aabb_of(h); var c := b.get_center()
	dep.position = Vector3(-c.x, -b.position.y, -c.z)
	h.scale = Vector3.ONE * (2.0 / b.size.y)
	h.position = Vector3(6.4 * TILE, 0, 11.4 * TILE)
	# asansör kafesi
	box(Vector3(4 * TILE - 0.4, 0.15, 2 * TILE - 0.4), Vector3(24 * TILE, 0.08, 3 * TILE), pbr("metal_plate", 0.5, Color(0.55, 0.5, 0.4)))
	var pm := flat(Color(0.2, 0, 0)); pm.emission_enabled = true; pm.emission = Color(1, 0.1, 0.1); pm.emission_energy_multiplier = 0.0
	elev_panel = box(Vector3(0.4, 0.6, 0.2), Vector3(24 * TILE, 1.5, 1 * TILE + 0.2), pm, false)

# ---- ışıklar
func _lights() -> void:
	moon = DirectionalLight3D.new()
	moon.light_color = Color(0.62, 0.72, 0.92)
	moon.light_energy = 0.9
	moon.shadow_enabled = hi
	moon.directional_shadow_max_distance = 60.0
	moon.light_volumetric_fog_energy = 0.4
	moon.rotation = Vector3(deg_to_rad(-52), deg_to_rad(-55), 0)
	add_child(moon)
	# bina ve kulübe üstünde yalnızca gölge düşüren görünmez çatı: ay ışığı içeri sızmasın
	for r in [[0, 0, 30, 13.5], [3, 16, 5, 4]]:
		var roof := MeshInstance3D.new()
		var bm := BoxMesh.new(); bm.size = Vector3(r[2] * TILE, 0.2, r[3] * TILE)
		roof.mesh = bm
		roof.position = Vector3(r[0] * TILE + r[2] * TILE / 2.0, 2.95, r[1] * TILE + r[3] * TILE / 2.0)
		roof.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY
		add_child(roof)
	var defs := [
		{"x": 11, "y": 8.5, "c": Color(0.87, 0.91, 1), "flicker": true},
		{"x": 18, "y": 10.5, "c": Color(0.87, 0.91, 1), "flicker": false},
		{"x": 3.5, "y": 8, "c": Color(0.85, 0.88, 1), "flicker": false},
		{"x": 15, "y": 2.5, "c": Color(0.85, 0.88, 1), "flicker": true},
		{"x": 25.5, "y": 9.5, "c": Color(1, 0.89, 0.69), "flicker": false},
		{"x": 24, "y": 2.5, "c": Color(1, 0.13, 0.13), "flicker": false, "alarm": true},
	]
	for r in defs:
		var l := OmniLight3D.new()
		l.light_color = r.c; l.light_energy = 0.0; l.omni_range = 15.0; l.omni_attenuation = 1.1
		l.shadow_enabled = hi
		l.position = Vector3(r.x * TILE, 2.6, r.y * TILE)
		add_child(l)
		var e: Dictionary = r.duplicate(); e["light"] = l
		room_lights.append(e)
	var safe := OmniLight3D.new()
	safe.light_color = Color(0.62, 1, 0.72); safe.light_energy = 2.2; safe.omni_range = 8.0
	safe.position = Vector3(3.5 * TILE, 2.5, 11.6 * TILE); safe.shadow_enabled = hi
	add_child(safe)
	booth_light = OmniLight3D.new()
	booth_light.light_color = Color(1, 0.83, 0.6); booth_light.light_energy = 1.8; booth_light.omni_range = 6.5
	booth_light.position = Vector3(5 * TILE, 2.2, 17.8 * TILE); booth_light.shadow_enabled = hi
	add_child(booth_light)
	var door_l := OmniLight3D.new()
	door_l.light_color = Color(1, 0.66, 0.32); door_l.light_energy = 3.0; door_l.omni_range = 12.0
	door_l.position = Vector3(30, 3.0, 29.4); door_l.shadow_enabled = hi
	door_l.light_volumetric_fog_energy = 2.0
	add_child(door_l)
	var lamp := SpotLight3D.new()
	lamp.light_color = Color(1, 0.78, 0.5); lamp.light_energy = 6.0; lamp.spot_range = 9.0; lamp.spot_angle = 50.0
	lamp.position = Vector3(36.0, 4.0, 31.2); lamp.rotation.x = -PI / 2
	lamp.shadow_enabled = hi; lamp.light_volumetric_fog_energy = 3.0
	add_child(lamp)

# ---- kar yağışı
func _snow() -> void:
	snow = GPUParticles3D.new()
	snow.amount = 4000 if hi else 1500
	snow.lifetime = 4.0
	snow.preprocess = 4.0
	snow.visibility_aabb = AABB(Vector3(-25, -2, -25), Vector3(50, 20, 50))
	var pm := ParticleProcessMaterial.new()
	pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	pm.emission_box_extents = Vector3(18, 4.0, 18)
	pm.direction = Vector3(0.2, -1, 0.1)
	pm.spread = 12.0
	pm.initial_velocity_min = 1.2; pm.initial_velocity_max = 2.0
	pm.gravity = Vector3(0.15, -0.4, 0)
	pm.turbulence_enabled = true; pm.turbulence_noise_strength = 0.6
	snow.process_material = pm
	var q := QuadMesh.new(); q.size = Vector2(0.035, 0.035)
	var sm := StandardMaterial3D.new()
	sm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	sm.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	sm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	sm.albedo_color = Color(1, 1, 1, 0.8)
	var gi := GradientTexture2D.new()
	var gr := Gradient.new(); gr.set_color(0, Color(1, 1, 1, 1)); gr.set_color(1, Color(1, 1, 1, 0))
	gi.gradient = gr; gi.fill = GradientTexture2D.FILL_RADIAL; gi.fill_from = Vector2(0.5, 0.5); gi.fill_to = Vector2(1, 0.5)
	sm.albedo_texture = gi
	q.material = sm
	snow.draw_pass_1 = q
	snow.position = Vector3(30, 12, 50)
	snow.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(snow)

# ------------------------------------------------------------------ çarpışma / görüş / yol
func solid_tile(x: int, y: int) -> bool:
	var c := tile_at(x, y)
	if c in SOLID: return true
	if c == "D" or c == "K":
		var d = doors.get("%d,%d" % [x, y])
		return d == null or not d.open
	return false

func hits_world(x: float, z: float, r: float) -> bool:
	var tx0 := int(floor((x - r) / TILE)); var tx1 := int(floor((x + r) / TILE))
	var ty0 := int(floor((z - r) / TILE)); var ty1 := int(floor((z + r) / TILE))
	for ty in range(ty0, ty1 + 1):
		for tx in range(tx0, tx1 + 1):
			if not solid_tile(tx, ty): continue
			var cx: float = clamp(x, tx * TILE, tx * TILE + TILE)
			var cz: float = clamp(z, ty * TILE, ty * TILE + TILE)
			if (x - cx) * (x - cx) + (z - cz) * (z - cz) < r * r: return true
	for p in props:
		var cx: float = clamp(x, p.x0, p.x1)
		var cz: float = clamp(z, p.z0, p.z1)
		if (x - cx) * (x - cx) + (z - cz) * (z - cz) < r * r: return true
	return false

func move_circle(x: float, z: float, dx: float, dz: float, r: float) -> Vector2:
	var nx := x + dx
	if hits_world(nx, z, r): nx = x
	var nz := z + dz
	if hits_world(nx, nz, r): nz = z
	return Vector2(nx, nz)

func ray_wall(x: float, z: float, dx: float, dz: float, max_d: float) -> float:
	var d := 0.0
	while d <= max_d:
		var px := x + dx * d
		var pz := z + dz * d
		var tx := int(floor(px / TILE)); var ty := int(floor(pz / TILE))
		if solid_tile(tx, ty) and tile_at(tx, ty) != "F":
			return d
		d += 0.2
	return max_d

func line_of_sight(x0: float, z0: float, x1: float, z1: float) -> bool:
	var dx := x1 - x0; var dz := z1 - z0; var d := sqrt(dx * dx + dz * dz)
	if d < 0.01: return true
	return ray_wall(x0, z0, dx / d, dz / d, d) >= d - 0.05

func find_path(sx: int, sy: int, gx: int, gy: int):
	var passf := func(x: int, y: int) -> bool:
		var c := tile_at(x, y)
		if c in SOLID: return false
		if c == "K":
			var d = doors.get("%d,%d" % [x, y])
			return d != null and d.open
		return true
	if not passf.call(gx, gy): return null
	var key := func(x: int, y: int) -> int: return y * W + x
	var open: Array = [Vector2i(sx, sy)]
	var came := {}
	var g := {key.call(sx, sy): 0}
	var f := {key.call(sx, sy): abs(gx - sx) + abs(gy - sy)}
	var closed := {}
	var guard := 0
	while open.size() and guard < 2000:
		guard += 1
		var bi := 0
		for i in range(1, open.size()):
			if f[key.call(open[i].x, open[i].y)] < f[key.call(open[bi].x, open[bi].y)]: bi = i
		var cur: Vector2i = open[bi]
		open.remove_at(bi)
		if cur.x == gx and cur.y == gy:
			var path: Array = [cur]
			var k: int = key.call(cur.x, cur.y)
			while came.has(k):
				var p: Vector2i = came[k]
				path.push_front(p)
				k = key.call(p.x, p.y)
			return path
		closed[key.call(cur.x, cur.y)] = true
		for o in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
			var n: Vector2i = cur + o
			var nk: int = key.call(n.x, n.y)
			if not passf.call(n.x, n.y) or closed.has(nk): continue
			var ng: int = g[key.call(cur.x, cur.y)] + 1
			if ng < g.get(nk, 1000000000):
				came[nk] = cur
				g[nk] = ng
				f[nk] = ng + abs(gx - n.x) + abs(gy - n.y)
				if not open.has(n): open.append(n)
	return null
