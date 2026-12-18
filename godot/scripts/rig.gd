# Kendi yonttuğumuz karakterler: pişmiş deri ağı + 17 kemik + prosedürel animasyon.
# Model yerelde +z'ye bakar; bu düğüm oyunun kuralına göre -z'ye bakar (iç düğüm π döndürülmüş).
class_name Rig
extends Node3D

const NAMES := ["hips", "spine", "chest", "neck", "head", "uarmL", "farmL", "handL", "uarmR", "farmR", "handR", "thighL", "shinL", "footL", "thighR", "shinR", "footR"]
const HIP_Y := 0.98
const JOINTS := {
	"shL": Vector3(0.2, 1.43, -0.01), "elL": Vector3(0.27, 1.15, -0.02), "haL": Vector3(0.31, 0.9, 0.01),
	"shR": Vector3(-0.2, 1.43, -0.01), "elR": Vector3(-0.27, 1.15, -0.02), "haR": Vector3(-0.31, 0.9, 0.01),
}
const RIFLE_CENTER := Vector3(-0.1, 1.36, 0.56)
const GRIP_R := Vector3(-0.1, 1.27, 0.22)
const GRIP_L := Vector3(-0.05, 1.3, 0.42)

static var mat_cache := {}
static var AIM_R: Array = []
static var AIM_L: Array = []

var inner: Node3D
var skel: Skeleton3D
var mesh: MeshInstance3D
var idx := {}
var tgt := {}
var cur := {}
var hip_y := HIP_Y
var hip_yt := HIP_Y
var hip_z := 0.0
var hip_zt := 0.0
var kick := 0.0
var gun: Node3D
var settled := false

func setup(look: String, shadows := true) -> void:
	inner = Node3D.new()
	inner.rotation.y = PI
	add_child(inner)
	var scn: PackedScene = load("res://assets/chars/%s.glb" % look)
	var root := scn.instantiate()
	inner.add_child(root)
	skel = root.find_child("Skeleton3D", true, false)
	mesh = root.find_child("body", true, false)
	if not mat_cache.has("skin"):
		var m := StandardMaterial3D.new()
		m.vertex_color_use_as_albedo = true
		m.vertex_color_is_srgb = false
		m.roughness = 0.82
		m.albedo_color = Color.WHITE
		mat_cache["skin"] = m
	mesh.material_override = mat_cache["skin"]
	mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadows else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mesh.extra_cull_margin = 2.0
	for n in NAMES:
		idx[n] = skel.find_bone(n)
		tgt[n] = Vector3.ZERO
		cur[n] = Vector3.ZERO
	if AIM_R.is_empty():
		AIM_R = solve_arm("R", GRIP_R, Vector3(-0.6, -1, -0.2))
		AIM_L = solve_arm("L", GRIP_L, Vector3(0.5, -1, 0))

# ------------------------------------------------------------ temel
func clear() -> void:
	for n in NAMES: tgt[n] = Vector3.ZERO
	hip_yt = HIP_Y; hip_zt = 0.0

func apply(dt: float, speed := 12.0) -> void:
	var k: float = min(1.0, dt * speed)
	for n in NAMES:
		cur[n] = cur[n].lerp(tgt[n], k)
		skel.set_bone_pose_rotation(idx[n], Basis.from_euler(cur[n], EULER_ORDER_XYZ).get_rotation_quaternion())
	hip_y += (hip_yt - hip_y) * k
	hip_z += (hip_zt - hip_z) * k
	skel.set_bone_pose_position(idx.hips, Vector3(0, hip_y, hip_z))

func add_rot(n: String, v: Vector3) -> void:
	var r: Vector3 = cur[n] + v
	skel.set_bone_pose_rotation(idx[n], Basis.from_euler(r, EULER_ORDER_XYZ).get_rotation_quaternion())

func legs(ph: float, amp: float, lift: float) -> void:
	var s := sin(ph)
	tgt.thighL.x = -amp * s; tgt.thighR.x = amp * s
	tgt.shinL.x = lift * max(0.0, s) + 0.1; tgt.shinR.x = lift * max(0.0, -s) + 0.1
	tgt.footL.x = -0.2 * s; tgt.footR.x = 0.2 * s

# ------------------------------------------------------------ iki kemikli IK (yalnızca bir kez)
static func solve_arm(side: String, target: Vector3, pole: Vector3) -> Array:
	var S: Vector3 = JOINTS["sh" + side]
	var Er: Vector3 = JOINTS["el" + side]
	var Hr: Vector3 = JOINTS["ha" + side]
	var L1 := S.distance_to(Er); var L2 := Er.distance_to(Hr)
	var dv := target - S
	var d: float = min(dv.length(), L1 + L2 - 0.001)
	var dir := dv.normalized()
	var a := (L1 * L1 - L2 * L2 + d * d) / (2.0 * d)
	var h := sqrt(max(0.0, L1 * L1 - a * a))
	var pv := (pole - dir * pole.dot(dir)).normalized()
	var E := S + dir * a + pv * h
	var Tc := S + dir * d
	var q1 := Quaternion((Er - S).normalized(), (E - S).normalized())
	var u2 := q1.inverse() * (Tc - E).normalized()
	var q2 := Quaternion((Hr - Er).normalized(), u2)
	return [q1.get_euler(EULER_ORDER_XYZ), q2.get_euler(EULER_ORDER_XYZ)]

func aim_upper() -> void:
	tgt.uarmR = AIM_R[0]; tgt.farmR = AIM_R[1]
	tgt.uarmL = AIM_L[0]; tgt.farmL = AIM_L[1]
	tgt.neck.x = 0.12; tgt.head.y = -0.12

# ------------------------------------------------------------ Nathan
func setup_player(shadows := true) -> void:
	setup("nathan", shadows)
	clear(); aim_upper()
	for n in NAMES: cur[n] = tgt[n]
	apply(1.0, 1000.0)
	var g: Node3D = load("res://assets/models/bolt_action_rifle_7_62.glb").instantiate()
	for m in g.find_children("*", "GeometryInstance3D", true, false):
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadows else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var hold := Node3D.new()
	hold.add_child(g)
	var b := World.aabb_of(hold)
	g.position = -b.get_center()
	# tüfeğin uzun ekseni yerel x → karakterin ileri yönü (+z)
	var holder_xf := Transform3D(Basis(Vector3.UP, -PI / 2), RIFLE_CENTER)
	var hand_xf := skel.get_bone_global_pose(idx.handR)
	var att := BoneAttachment3D.new()
	att.bone_name = "handR"
	skel.add_child(att)
	hold.transform = hand_xf.affine_inverse() * holder_xf
	att.add_child(hold)
	gun = hold

func anim_player(dt: float, time: float, moving: float) -> void:
	clear(); aim_upper()
	if moving > 0.05:
		var ph := time * 10.5
		legs(ph, 0.7 * moving, 0.9 * moving)
		hip_yt = HIP_Y - 0.03 - abs(sin(ph)) * 0.035
		tgt.spine.x = 0.05; tgt.hips.y = sin(ph) * 0.06
	else:
		hip_yt = HIP_Y - 0.04 + sin(time * 1.6) * 0.006
		tgt.thighL.x = -0.25; tgt.shinL.x = 0.35; tgt.thighR.x = 0.15; tgt.shinR.x = 0.25
		tgt.thighR.z = -0.06; tgt.thighL.z = 0.06
	if kick > 0.0:
		kick = max(0.0, kick - dt * 7.0)
		tgt.chest.x -= 0.12 * kick; tgt.uarmR.x += 0.15 * kick; tgt.uarmL.x += 0.15 * kick
	apply(dt, 14.0)

# ------------------------------------------------------------ ölü / ceset
func dead_pose(side: float) -> void:
	hip_yt = 0.13
	tgt.hips.x = -PI / 2
	tgt.head.y = 0.7 * side
	tgt.uarmL = Vector3(0, 0, 1.1); tgt.uarmR = Vector3(0.3, 0, -1.4); tgt.farmR.z = -0.6
	tgt.thighL = Vector3(0, 0, 0.2); tgt.thighR = Vector3(0.15, 0, -0.1); tgt.shinR.x = 0.5

func pose_static_dead(side: float) -> void:
	clear(); dead_pose(side)
	for n in NAMES: cur[n] = tgt[n]
	hip_y = hip_yt
	apply(1.0, 1000.0)

# ------------------------------------------------------------ enfekte
# e: Dictionary (state, idle, dead, fall, speed_now, lunge, bite, hit_t, seed)
func anim_infected(e: Dictionary, dt: float, time: float) -> void:
	clear()
	var sd: float = e.seed
	if e.dead:
		dead_pose(1.0 if fmod(sd, 2.0) > 1.0 else -1.0)
		if settled: return
		if e.get("fall", 0.0) >= 1.0:
			apply(1.0, 1000.0); settled = true; return
		e.fall = min(1.0, e.get("fall", 0.0) + dt * 1.6)
		apply(dt, 9.0)
		return
	settled = false
	var moving: bool = e.speed_now > 0.3
	if e.state == "idle" and e.idle == "huddle":
		var r := sin(time * 2.2 + sd) * 0.08
		hip_yt = 0.5
		tgt.thighL = Vector3(-1.7, 0, 0.25); tgt.thighR = Vector3(-1.7, 0, -0.25); tgt.shinL.x = 2.1; tgt.shinR.x = 2.1
		tgt.footL.x = -0.4; tgt.footR.x = -0.4
		tgt.spine.x = 0.7 + r; tgt.chest.x = 0.35; tgt.neck.x = 0.3; tgt.head.z = sin(time * 37.0 + sd) * 0.04
		tgt.uarmL = Vector3(-1.1, 0, -0.35); tgt.farmL = Vector3(-1.2, 0, 0.6); tgt.uarmR = Vector3(-1.1, 0, 0.35); tgt.farmR = Vector3(-1.2, 0, -0.6)
		apply(dt, 8.0)
	elif e.state == "chase" or (moving and e.speed_now > 2.0):
		var ph := time * 13.0 + sd
		var s := sin(ph)
		hip_yt = HIP_Y - 0.04 - abs(s) * 0.05
		tgt.spine.x = 0.38 + (0.2 if e.lunge > 0.0 else 0.0); tgt.chest.x = 0.2; tgt.neck.x = -0.35; tgt.head.x = -0.15
		tgt.chest.y = 0.15 * s
		if moving: legs(ph, 0.95, 1.2)
		else:
			tgt.thighL.x = -0.3; tgt.shinL.x = 0.4; tgt.thighR.x = 0.2; tgt.shinR.x = 0.3
		var reach := -1.55 if e.lunge > 0.0 else -1.2
		tgt.uarmL = Vector3(reach + 0.35 * s, 0, 0.25); tgt.farmL.x = -0.5
		tgt.uarmR = Vector3(reach - 0.1 - 0.35 * s, 0, -0.25); tgt.farmR.x = -0.4
		if e.bite > 1.0:
			tgt.spine.x += 0.35; tgt.neck.x = 0.2; tgt.head.x = 0.3
			tgt.uarmL.x = -1.7; tgt.uarmR.x = -1.7; tgt.farmL.x = -0.9; tgt.farmR.x = -0.9
		apply(dt, 16.0)
	elif moving:
		var ph := time * 5.0 + sd
		var s := sin(ph)
		legs(ph, 0.42, 0.55)
		hip_yt = HIP_Y - abs(s) * 0.025
		tgt.spine.x = 0.15; tgt.neck.x = 0.25; tgt.head.z = 0.3 + sin(time * 0.7 + sd) * 0.1
		tgt.uarmL = Vector3(-0.25 + 0.2 * s, 0, 0.12); tgt.uarmR = Vector3(-0.25 - 0.2 * s, 0, -0.12)
		tgt.farmL.x = -0.5; tgt.farmR.x = -0.35
		apply(dt, 10.0)
	else:
		var tw := sin(time * 1.3 + sd)
		var jerk := 0.35 if sin(time * 23.0 + sd * 3.0) > 0.96 else 0.0
		hip_yt = HIP_Y - 0.02
		tgt.spine.x = 0.12 + tw * 0.04; tgt.spine.z = tw * 0.05; tgt.neck.x = 0.35
		tgt.head.z = 0.25 * sin(time * 0.9 + sd) + jerk
		tgt.uarmL = Vector3(-0.15, 0, 0.1); tgt.uarmR = Vector3(-0.2, 0, -0.1); tgt.farmL.x = -0.35; tgt.farmR.x = -0.5
		tgt.thighL.z = 0.04; tgt.thighR.z = -0.04; tgt.shinL.x = 0.12; tgt.shinR.x = 0.12
		apply(dt, 6.0)
	if e.hit_t > 0.0:
		e.hit_t -= dt
		var k: float = max(0.0, e.hit_t) / 0.18
		add_rot("chest", Vector3(-0.25 * k, 0, 0))
		add_rot("head", Vector3(-0.3 * k, 0, 0))
