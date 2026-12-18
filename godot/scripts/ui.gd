# Arayüz: HUD, nişangâh, mini harita, bildirimler, balonlar, menüler ve pencereler (tamamı kodla).
class_name UI
extends CanvasLayer

const GREEN := Color(0.49, 1.0, 0.6)
const RED := Color(0.85, 0.19, 0.17)
const TXT := Color(0.84, 0.88, 0.85)
const DIM := Color(0.5, 0.56, 0.52)

var main
var theme_: Theme
var root: Control
var hud_root: Control
var hp_bar: ProgressBar
var inf_bar: ProgressBar
var hp_num: Label
var inf_num: Label
var info_lbl: Label
var ammo_lbl: Label
var weapon_lbl: Label
var quick_lbls: Array = []
var act_lbl: Label
var minimap: MiniMap
var cross: Crosshair
var hurt: ColorRect
var toasts: VBoxContainer
var bubble_layer: Control
var bubbles := {}
var modal: Control
var modal_box: VBoxContainer
var menu_root: Control
var current := ""
var back_fn: Callable
var last_hud := ""

func _ready() -> void:
	layer = 10
	theme_ = _make_theme()
	root = Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.theme = theme_
	add_child(root)
	_vignette()
	_build_hud()
	bubble_layer = Control.new(); bubble_layer.set_anchors_preset(Control.PRESET_FULL_RECT)
	bubble_layer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(bubble_layer)
	toasts = VBoxContainer.new()
	toasts.set_anchors_preset(Control.PRESET_CENTER_TOP)
	toasts.position = Vector2(-300, 90); toasts.custom_minimum_size = Vector2(600, 0)
	toasts.alignment = BoxContainer.ALIGNMENT_BEGIN
	toasts.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(toasts)
	menu_root = Control.new(); menu_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	menu_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(menu_root)
	modal = Control.new(); modal.set_anchors_preset(Control.PRESET_FULL_RECT)
	var dim := ColorRect.new(); dim.color = Color(0, 0, 0, 0.6); dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	modal.add_child(dim)
	var center := CenterContainer.new(); center.set_anchors_preset(Control.PRESET_FULL_RECT)
	modal.add_child(center)
	var panel := PanelContainer.new()
	panel.custom_minimum_size = Vector2(760, 0)
	center.add_child(panel)
	var sc := ScrollContainer.new()
	sc.custom_minimum_size = Vector2(760, 0)
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	panel.add_child(sc)
	modal_box = VBoxContainer.new()
	modal_box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	modal_box.add_theme_constant_override("separation", 12)
	sc.add_child(modal_box)
	sc.set_meta("panel", panel)
	modal.visible = false
	root.add_child(modal)
	cross = Crosshair.new(); cross.mouse_filter = Control.MOUSE_FILTER_IGNORE
	cross.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.add_child(cross)
	show_game(false)

# ------------------------------------------------------------ tema
func _box(bg: Color, border: Color, bw := 1, rad := 3, pad := 10) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg; s.border_color = border
	s.set_border_width_all(bw); s.set_corner_radius_all(rad)
	s.content_margin_left = pad + 4; s.content_margin_right = pad + 4
	s.content_margin_top = pad; s.content_margin_bottom = pad
	return s

func _make_theme() -> Theme:
	var t := Theme.new()
	var f := SystemFont.new()
	f.font_names = PackedStringArray(["DejaVu Sans Mono", "Consolas", "Cascadia Mono", "Courier New", "monospace"])
	t.default_font = f
	t.default_font_size = 20
	t.set_color("font_color", "Label", TXT)
	t.set_stylebox("panel", "PanelContainer", _box(Color(0.04, 0.06, 0.05, 0.96), Color(0.25, 0.4, 0.3), 1, 4, 22))
	t.set_stylebox("normal", "Button", _box(Color(0.08, 0.11, 0.09), Color(0.22, 0.32, 0.26)))
	t.set_stylebox("hover", "Button", _box(Color(0.11, 0.17, 0.13), GREEN.darkened(0.3)))
	t.set_stylebox("pressed", "Button", _box(Color(0.15, 0.25, 0.18), GREEN))
	t.set_stylebox("focus", "Button", _box(Color(0, 0, 0, 0), GREEN.darkened(0.4)))
	t.set_stylebox("disabled", "Button", _box(Color(0.06, 0.07, 0.07), Color(0.15, 0.17, 0.16)))
	t.set_color("font_color", "Button", TXT)
	t.set_color("font_hover_color", "Button", GREEN)
	t.set_color("font_disabled_color", "Button", Color(0.35, 0.38, 0.36))
	t.set_stylebox("background", "ProgressBar", _box(Color(0.05, 0.06, 0.06, 0.8), Color(0.2, 0.25, 0.22), 1, 2, 0))
	t.set_stylebox("fill", "ProgressBar", _box(GREEN.darkened(0.2), Color(0, 0, 0, 0), 0, 2, 0))
	return t

func _vignette() -> void:
	var gt := GradientTexture2D.new()
	var gr := Gradient.new()
	gr.set_color(0, Color(0, 0, 0, 0)); gr.set_color(1, Color(0, 0, 0, 0.75))
	gr.set_offset(0, 0.55)
	gt.gradient = gr; gt.fill = GradientTexture2D.FILL_RADIAL
	gt.fill_from = Vector2(0.5, 0.5); gt.fill_to = Vector2(1.05, 0.5)
	var tr := TextureRect.new(); tr.texture = gt
	tr.set_anchors_preset(Control.PRESET_FULL_RECT)
	tr.stretch_mode = TextureRect.STRETCH_SCALE
	tr.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(tr)

func _lbl(text: String, size := 20, col := TXT) -> Label:
	var l := Label.new(); l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", col)
	l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.8))
	l.add_theme_constant_override("shadow_offset_x", 1); l.add_theme_constant_override("shadow_offset_y", 1)
	return l

# ------------------------------------------------------------ HUD
func _bar(col: Color) -> ProgressBar:
	var b := ProgressBar.new()
	b.custom_minimum_size = Vector2(260, 14)
	b.show_percentage = false
	b.max_value = 100
	var fill := _box(col, Color(0, 0, 0, 0), 0, 2, 0)
	b.add_theme_stylebox_override("fill", fill)
	return b

func _build_hud() -> void:
	hud_root = Control.new(); hud_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	hud_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(hud_root)
	# sol üst: can / enfeksiyon
	var tl := VBoxContainer.new(); tl.position = Vector2(28, 24)
	tl.add_theme_constant_override("separation", 6)
	hud_root.add_child(tl)
	var r1 := HBoxContainer.new(); tl.add_child(r1)
	r1.add_child(_lbl("CAN", 16, DIM)); hp_bar = _bar(Color(0.75, 0.2, 0.18)); r1.add_child(hp_bar)
	hp_num = _lbl("100", 16); r1.add_child(hp_num)
	var r2 := HBoxContainer.new(); tl.add_child(r2)
	r2.add_child(_lbl("ENF", 16, DIM)); inf_bar = _bar(Color(0.45, 0.75, 0.25)); r2.add_child(inf_bar)
	inf_num = _lbl("0", 16); r2.add_child(inf_num)
	r1.get_child(0).custom_minimum_size.x = 48; r2.get_child(0).custom_minimum_size.x = 48
	info_lbl = _lbl("", 16, DIM); tl.add_child(info_lbl)
	# sağ alt: silah ve mermi
	var br := VBoxContainer.new()
	br.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	br.position = Vector2(-300, -130); br.custom_minimum_size = Vector2(270, 0)
	br.alignment = BoxContainer.ALIGNMENT_END
	hud_root.add_child(br)
	weapon_lbl = _lbl("", 18, DIM); weapon_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT; br.add_child(weapon_lbl)
	ammo_lbl = _lbl("", 48, TXT); ammo_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT; br.add_child(ammo_lbl)
	# sol alt: hızlı eşyalar
	var bl := HBoxContainer.new()
	bl.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	bl.position = Vector2(28, -90)
	bl.add_theme_constant_override("separation", 10)
	hud_root.add_child(bl)
	for i in 2:
		var pc := PanelContainer.new(); pc.custom_minimum_size = Vector2(120, 56)
		var l := _lbl("", 18); l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		pc.add_child(l); bl.add_child(pc); quick_lbls.append(l)
	var keys := _lbl("WASD hareket · Fare nişan · Sol tık ateş · R şarjör · Q silah · F fener · E etkileşim · Tab çanta · Esc menü", 13, Color(0.45, 0.5, 0.47, 0.8))
	keys.set_anchors_preset(Control.PRESET_BOTTOM_LEFT); keys.position = Vector2(28, -26)
	hud_root.add_child(keys)
	# alt orta: etkileşim
	act_lbl = _lbl("", 22, GREEN)
	act_lbl.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	act_lbl.position = Vector2(-400, -150); act_lbl.custom_minimum_size = Vector2(800, 0)
	act_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hud_root.add_child(act_lbl)
	# sağ üst: mini harita
	minimap = MiniMap.new(); minimap.ui = self
	minimap.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	minimap.position = Vector2(-250, 24); minimap.size = Vector2(224, 224)
	minimap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud_root.add_child(minimap)
	hurt = ColorRect.new(); hurt.color = Color(0.6, 0, 0, 0)
	hurt.set_anchors_preset(Control.PRESET_FULL_RECT); hurt.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud_root.add_child(hurt)

func show_game(on: bool) -> void:
	hud_root.visible = on
	cross.visible = on
	if not on:
		for k in bubbles.keys(): bubble_off(k)

func hurt_flash() -> void:
	hurt.color.a = 0.35
	create_tween().tween_property(hurt, "color:a", 0.0, 0.5)

func hud(WEAPONS: Dictionary) -> void:
	var p: Dictionary = main.G.p
	var w: Dictionary = p.w[p.weapon]
	var key := "%d|%d|%d|%d|%d|%d|%s|%s|%s|%s|%s" % [p.hp, p.inf, p.credits, p.battery, w.mag, w.res, p.reload_t > 0, p.light, p.weapon, str(p.bag), str(p.quick)]
	cross.reloading = p.reload_t > 0.0
	if key == last_hud: return
	last_hud = key
	hp_bar.value = p.hp; inf_bar.value = p.inf
	hp_num.text = str(int(round(p.hp))); inf_num.text = str(int(round(p.inf)))
	info_lbl.text = "%s %d    %s %d%%%s" % [Game.t("credit"), p.credits, Game.t("battery"), int(p.battery), "" if p.light else " ✕"]
	weapon_lbl.text = Game.t(p.weapon).to_upper()
	ammo_lbl.text = "…" if p.reload_t > 0.0 else "%d / %d" % [w.mag, w.res]
	ammo_lbl.add_theme_color_override("font_color", RED if w.mag == 0 else TXT)
	for i in 2:
		var type = p.quick[i]
		var it = Game.D.ITEMS.get(type) if type != null else null
		var n := 0
		for x in p.bag: if x == type: n += 1
		quick_lbls[i].text = "[%d] %s ×%d" % [i + 1, it.icon, n] if it else "[%d]" % (i + 1)
		if it: quick_lbls[i].add_theme_color_override("font_color", Color(it.color) if n > 0 else DIM)

func set_act(a) -> void:
	if a == null: act_lbl.text = ""; return
	act_lbl.text = "[E]  " + a[0]
	act_lbl.add_theme_color_override("font_color", Color(1, 0.55, 0.5) if a[1] else GREEN)

func minimap_update(tx: int, ty: int) -> void:
	minimap.tx = tx; minimap.ty = ty
	minimap.queue_redraw()

class MiniMap extends Control:
	var ui
	var tx := 0
	var ty := 0
	const COLS := {"#": Color("#6b7a70"), "R": Color("#2a302c"), "F": Color("#56605a"), ".": Color("#1c2a21"), ",": Color("#26302b"), "S": Color("#1f6b3a"), "E": Color("#7a6a2a"), "D": Color("#3d8a5a"), "K": Color("#a23a32")}
	func _draw() -> void:
		var G: Dictionary = ui.main.G
		if G.is_empty(): return
		var w: World = ui.main.world
		draw_rect(Rect2(Vector2.ZERO, size), Color(0, 0, 0, 0.45))
		var R := 11
		var s := size.x / (R * 2 + 1)
		for y in range(ty - R, ty + R + 1):
			for x in range(tx - R, tx + R + 1):
				if x < 0 or y < 0 or x >= w.W or y >= w.H or not G.fx.seen.has(y * w.W + x): continue
				var ch := w.tile_at(x, y)
				if not COLS.has(ch): continue
				draw_rect(Rect2((x - tx + R) * s, (y - ty + R) * s, s + 0.5, s + 0.5), COLS[ch])
		var c := Vector2((G.p.x / w.TILE - tx + R) * s, (G.p.z / w.TILE - ty + R) * s)
		var a := atan2(G.p.dir[1], G.p.dir[0])
		var pts := PackedVector2Array([Vector2(9, 0), Vector2(-6, -6), Vector2(-3, 0), Vector2(-6, 6)])
		for i in pts.size(): pts[i] = c + pts[i].rotated(a)
		draw_colored_polygon(pts, GREEN)
		draw_rect(Rect2(Vector2.ZERO, size), Color(0.25, 0.4, 0.3), false, 1.0)

class Crosshair extends Control:
	var reloading := false
	func _process(_dt: float) -> void:
		if visible: queue_redraw()
	func _draw() -> void:
		var m := get_viewport().get_mouse_position()
		var col := Color(1, 0.85, 0.4, 0.9) if reloading else Color(0.6, 1, 0.7, 0.9)
		for d in [Vector2(1, 0), Vector2(-1, 0), Vector2(0, 1), Vector2(0, -1)]:
			draw_line(m + d * 6, m + d * 16, Color(0, 0, 0, 0.6), 4.0)
			draw_line(m + d * 6, m + d * 16, col, 2.0)
		draw_circle(m, 1.8, col)

# ------------------------------------------------------------ bildirim / balon
func toast(msg: String) -> void:
	var l := _lbl(msg, 20, TXT)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	toasts.add_child(l)
	var tw := create_tween()
	tw.tween_interval(2.2)
	tw.tween_property(l, "modulate:a", 0.0, 0.5)
	tw.tween_callback(l.queue_free)
	while toasts.get_child_count() > 3: toasts.get_child(0).free()

func bubble(id: String, text: String, dur: float, mutter := false) -> void:
	var b = bubbles.get(id)
	if b == null:
		var l := _lbl("", 19 if not mutter else 17, TXT if not mutter else Color(0.75, 0.6, 0.55))
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.custom_minimum_size = Vector2(420, 0)
		if mutter: l.add_theme_font_override("font", _italic())
		bubble_layer.add_child(l)
		b = {"l": l}
		bubbles[id] = b
	b.l.text = text
	b.l.modulate.a = 1.0
	b.until = Time.get_ticks_msec() + dur * 1000.0

var _it_font: Font
func _italic() -> Font:
	if _it_font == null:
		var f := SystemFont.new()
		f.font_names = PackedStringArray(["DejaVu Sans Mono", "Consolas", "monospace"])
		f.font_italic = true
		_it_font = f
	return _it_font

func bubble_off(id: String) -> void:
	if bubbles.has(id):
		bubbles[id].l.queue_free()
		bubbles.erase(id)

func update_bubbles(G: Dictionary, cam: Camera3D, player: Node3D) -> void:
	var now := Time.get_ticks_msec()
	for id in bubbles.keys():
		var b: Dictionary = bubbles[id]
		if now > b.until: bubble_off(id); continue
		var pos: Vector3
		if id == "player": pos = player.position + Vector3(0, 2.3, 0)
		else:
			var found = null
			for e in G.inf: if e.id == id: found = e
			if found == null or found.dead: bubble_off(id); continue
			pos = Vector3(found.x, 2.2, found.z)
		if cam.is_position_behind(pos): b.l.modulate.a = 0.0; continue
		var sp := cam.unproject_position(pos)
		b.l.position = sp - Vector2(b.l.size.x / 2, b.l.size.y)
		b.l.modulate.a = 0.0 if b.until - now < 400 else 1.0

# ------------------------------------------------------------ pencereler
func _open(name: String, back: Callable = Callable()) -> void:
	for c in modal_box.get_children(): c.queue_free()
	modal.visible = true
	current = name
	back_fn = back

func close() -> void:
	modal.visible = false
	current = ""
	for c in modal_box.get_children(): c.queue_free()

func back() -> void:
	if back_fn.is_valid(): back_fn.call()

func _h(text: String, col := GREEN, size := 28) -> Label:
	var l := _lbl(text, size, col)
	modal_box.add_child(l)
	return l

func _p(text: String, col := TXT, size := 19) -> Label:
	var l := _lbl(text, size, col)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size = Vector2(700, 0)
	modal_box.add_child(l)
	return l

func _row(parent: Control = null) -> HFlowContainer:
	var r := HFlowContainer.new()
	r.add_theme_constant_override("h_separation", 10)
	r.add_theme_constant_override("v_separation", 10)
	(parent if parent else modal_box).add_child(r)
	return r

func _btn(parent: Control, text: String, f: Callable, primary := false) -> Button:
	var b := Button.new(); b.text = text
	b.custom_minimum_size = Vector2(0, 44)
	if primary:
		b.add_theme_stylebox_override("normal", _box(Color(0.1, 0.22, 0.14), GREEN.darkened(0.2)))
		b.add_theme_color_override("font_color", GREEN)
	b.pressed.connect(func(): Sfx.play("beep", 0.3); f.call())
	parent.add_child(b)
	return b

func _scroll_text(text: String) -> void:
	var sc := ScrollContainer.new()
	sc.custom_minimum_size = Vector2(700, 420)
	var l := _lbl(text, 18, TXT)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size = Vector2(680, 0)
	sc.add_child(l)
	modal_box.add_child(sc)

# ---- ana menü
func menu(has_save: bool) -> void:
	for c in menu_root.get_children(): c.queue_free()
	close()
	var v := VBoxContainer.new()
	v.position = Vector2(110, 180)
	v.add_theme_constant_override("separation", 14)
	menu_root.add_child(v)
	var t := _lbl("BLACK MONTANA", 72, Color(0.9, 0.92, 0.9)); v.add_child(t)
	var st := _lbl(Game.t("subtitle"), 20, Color(0.85, 0.3, 0.26)); v.add_child(st)
	var sp := Control.new(); sp.custom_minimum_size = Vector2(0, 40); v.add_child(sp)
	var items := [
		[Game.t("continue"), func(): _menu_off(); main.continue_game(), has_save],
		[Game.t("newGame"), func():
			if Game.has_save():
				_confirm(Game.t("newGame") + "?", "Your current save will be deleted." if Game.settings.lang == "en" else "Mevcut kayıt silinecek.", func(): _menu_off(); main.new_game())
			else:
				_menu_off(); main.new_game(), true],
		[Game.t("settings"), func(): settings(close), true],
		[Game.t("archive"), func(): archive(Game.load_save(), close), true],
		[Game.t("credits"), func():
			_open("credits", close); _h(Game.t("credits")); _p(Game.t("creditsText")); _btn(_row(), Game.t("back"), close, true), true],
		["Çıkış" if Game.settings.lang == "tr" else "Quit", func(): get_tree().quit(), true],
	]
	for it in items:
		var b := Button.new(); b.text = "  " + it[0]
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.custom_minimum_size = Vector2(340, 50)
		b.add_theme_font_size_override("font_size", 24)
		b.disabled = not it[2]
		var f: Callable = it[1]
		b.pressed.connect(func(): Sfx.play("beep", 0.3); f.call())
		v.add_child(b)
	var ver := _lbl("Semt 1 — Yüzey ve Giriş  ·  Godot sürümü", 14, DIM)
	ver.set_anchors_preset(Control.PRESET_BOTTOM_LEFT); ver.position = Vector2(110, -50)
	menu_root.add_child(ver)

func _menu_off() -> void:
	for c in menu_root.get_children(): c.queue_free()

func _confirm(title: String, text: String, yes: Callable) -> void:
	_open("confirm", close)
	_h(title); _p(text)
	var r := _row()
	_btn(r, Game.t("ok"), func(): close(); yes.call(), true)
	_btn(r, Game.t("back"), close)

# ---- brifing
func briefing(on_start: Callable) -> void:
	_open("briefing", func(): pass)
	_h(Game.t("briefingTitle"))
	var lines = Game.t("briefing")
	var full: String = "\n\n".join(PackedStringArray(lines)) if lines is Array else str(lines)
	var l := _lbl("", 19, TXT)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size = Vector2(700, 0)
	l.text = full
	l.visible_characters = 0
	modal_box.add_child(l)
	var r := _row()
	var go := _btn(r, Game.t("startMission"), on_start, true)
	go.visible = false
	var skip := _btn(r, "»", func(): pass)
	var state := {"done": false}
	var finish := func():
		state.done = true; l.visible_characters = -1; go.visible = true; skip.visible = false
	skip.pressed.connect(finish)
	back_fn = finish
	while not state.done and is_instance_valid(l):
		await get_tree().create_timer(0.028).timeout
		if state.done or not is_instance_valid(l): break
		l.visible_characters += 2
		if l.visible_characters % 6 == 0: Sfx.play("beep", 0.15)
		if l.visible_characters >= full.length(): finish.call()

# ---- ayarlar
func settings(on_back: Callable) -> void:
	_open("settings", on_back)
	var s: Dictionary = Game.settings
	_h(Game.t("settings"))
	_p(Game.t("language"), DIM)
	var r := _row()
	for o in [["tr", "Türkçe"], ["en", "English"]]:
		var v: String = o[0]
		_btn(r, o[1], func(): s.lang = v; Game.save_settings(); settings(on_back), s.lang == v)
	_p("%s: %d" % [Game.t("volume"), s.vol], DIM)
	var sl := HSlider.new(); sl.min_value = 0; sl.max_value = 100; sl.value = s.vol
	sl.custom_minimum_size = Vector2(600, 30)
	sl.value_changed.connect(func(v): s.vol = int(v); Game.save_settings())
	modal_box.add_child(sl)
	_p(Game.t("quality") + "  (" + ("yeni oyunda/yüklemede uygulanır" if s.lang == "tr" else "applies on next load") + ")", DIM)
	var r2 := _row()
	for o in [["low", "Düşük" if s.lang == "tr" else "Low"], ["high", "Yüksek" if s.lang == "tr" else "High"], ["ultra", "Ultra"]]:
		var v: String = o[0]
		_btn(r2, o[1], func(): s.quality = v; Game.save_settings(); settings(on_back), s.quality == v)
	var r3 := _row()
	_btn(r3, ("Tam ekran" if s.lang == "tr" else "Fullscreen") + (" ✓" if DisplayServer.window_get_mode() == DisplayServer.WINDOW_MODE_FULLSCREEN else ""), func():
		var fs := DisplayServer.window_get_mode() == DisplayServer.WINDOW_MODE_FULLSCREEN
		DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED if fs else DisplayServer.WINDOW_MODE_FULLSCREEN)
		settings(on_back))
	_btn(_row(), Game.t("back"), on_back, true)

# ---- duraklatma
func pause_menu() -> void:
	_open("pause", main.close_modal)
	_h("NATHAN CROSS")
	var r := _row()
	_btn(r, Game.t("resume"), main.close_modal, true)
	_btn(r, Game.t("bag"), bag)
	_btn(r, Game.t("archive"), func(): archive(main.serialize(), pause_menu))
	_btn(r, Game.t("settings"), func(): settings(pause_menu))
	_btn(r, Game.t("mainMenu"), main.to_menu)

# ---- çanta
func _cell(parent: Control, id, f: Callable, sel := false) -> void:
	var it = Game.D.ITEMS.get(id) if id != null else null
	var b := Button.new()
	b.custom_minimum_size = Vector2(150, 70)
	b.text = ("%s\n%s" % [it.icon, Game.L(it.name)]) if it else ""
	b.add_theme_font_size_override("font_size", 15)
	if it: b.add_theme_color_override("font_color", Color(it.color))
	if sel: b.add_theme_stylebox_override("normal", _box(Color(0.12, 0.2, 0.15), GREEN))
	b.pressed.connect(f)
	parent.add_child(b)

func bag(sel := -1) -> void:
	_open("bag", main.close_modal)
	var p: Dictionary = main.G.p
	_h(Game.t("bag"))
	var cols := HBoxContainer.new(); cols.add_theme_constant_override("separation", 24)
	modal_box.add_child(cols)
	var left := VBoxContainer.new(); cols.add_child(left)
	var grid := GridContainer.new(); grid.columns = 4
	grid.add_theme_constant_override("h_separation", 6); grid.add_theme_constant_override("v_separation", 6)
	left.add_child(grid)
	for i in p.bag.size():
		var ii: int = i
		_cell(grid, p.bag[i], func(): bag(ii), i == sel)
	var right := VBoxContainer.new(); cols.add_child(right)
	for k in ["rifle", "shotgun"]:
		if p.w[k].owned: right.add_child(_lbl("%s: %d / %d" % [Game.t(k), p.w[k].mag, p.w[k].res], 18))
	right.add_child(_lbl("%s: %d" % [Game.t("credit"), p.credits], 18))
	right.add_child(_lbl(Game.t("keys") + ":", 18, DIM))
	if p.keys.is_empty(): right.add_child(_lbl("  " + Game.t("empty"), 16, DIM))
	for k in p.keys: right.add_child(_lbl("  ⚿ " + Game.L(Game.D.KEYS[k].name), 16))
	if sel >= 0 and p.bag[sel] != null:
		var it: Dictionary = Game.D.ITEMS[p.bag[sel]]
		_p(Game.L(it.name), GREEN, 20)
		_p(Game.L(it.desc), TXT, 17)
		var r := _row()
		_btn(r, Game.t("use"), func(): main.use_item(sel); bag(), true)
		_btn(r, Game.t("toQuick") + " 1", func(): p.quick[0] = p.bag[sel]; bag(sel))
		_btn(r, Game.t("toQuick") + " 2", func(): p.quick[1] = p.bag[sel]; bag(sel))
		_btn(r, Game.t("drop"), func(): p.bag[sel] = null; bag())
	_btn(_row(), Game.t("close"), main.close_modal)

# ---- arşiv
func archive(save, on_back: Callable, tab := "doc", reading := "") -> void:
	_open("archive", on_back)
	var docs: Array = save.p.docs if save != null else []
	var coll: Array = save.p.coll if save != null else []
	if reading != "":
		var d = Game.D.DOCS.get(reading, Game.D.COLL_ITEMS.get(reading))
		_h(Game.L(d.get("title", d.get("name"))))
		_scroll_text(Game.L(d.body))
		back_fn = func(): archive(save, on_back, tab)
		_btn(_row(), Game.t("back"), back_fn, true)
		return
	_h(Game.t("archive"))
	var tr := _row()
	for o in [["doc", Game.t("docs")], ["audio", Game.t("audio")], ["coll", Game.t("collect")]]:
		var k: String = o[0]
		_btn(tr, o[1], func(): archive(save, on_back, k), k == tab)
	if tab == "coll":
		for k in Game.D.COLLECTIONS:
			var c: Dictionary = Game.D.COLLECTIONS[k]
			var have := []
			for id in coll: if Game.D.COLL_ITEMS.has(id) and Game.D.COLL_ITEMS[id].set == k: have.append(id)
			_p("%s — %d / %d" % [Game.L(c.name), have.size(), int(c.total)], DIM)
			var r := _row()
			for id in have:
				var i2: String = id
				_btn(r, Game.L(Game.D.COLL_ITEMS[id].name), func(): archive(save, on_back, tab, i2))
	else:
		var r := _row()
		var n := 0
		for id in docs:
			if Game.D.DOCS.has(id) and Game.D.DOCS[id].kind == tab:
				var i2: String = id
				_btn(r, Game.L(Game.D.DOCS[id].title), func(): archive(save, on_back, tab, i2))
				n += 1
		if n == 0: _p(Game.t("noDocs"), DIM)
	_btn(_row(), Game.t("back"), on_back)

# ---- arama / ganimet
func _loot_name(x: Dictionary) -> String:
	if x.has("item"): return "%s %s" % [Game.D.ITEMS[x.item].icon, Game.L(Game.D.ITEMS[x.item].name)]
	if x.has("ammo"): return "▪ %d × %s" % [int(x.n), Game.t("rifleAmmo" if x.ammo == "rifle" else "shells")]
	if x.has("credits"): return "¤ %d %s" % [int(x.credits), Game.t("credit")]
	if x.has("doc"): return "▤ " + Game.L(Game.D.DOCS[x.doc].title)
	if x.has("key"): return "⚿ " + Game.L(Game.D.KEYS[x.key].name)
	if x.has("coll"): return "★ " + Game.L(Game.D.COLL_ITEMS[x.coll].name)
	if x.has("weapon"): return "⌐ " + Game.t(x.weapon)
	return "?"

func loot(title: String, list: Array, take: Callable, on_close: Callable) -> void:
	_open("loot", on_close)
	_h(title)
	if list.is_empty(): _p(Game.t("empty"), DIM)
	var v := VBoxContainer.new(); modal_box.add_child(v)
	for i in list.size():
		var ii: int = i
		_btn(v, _loot_name(list[i]), func():
			var x: Dictionary = list[ii]
			if not take.call(x): return
			list.remove_at(ii)
			if x.has("doc"): _show_doc(x.doc, func(): loot(title, list, take, on_close))
			else: loot(title, list, take, on_close))
	var r := _row()
	if list.size():
		_btn(r, Game.t("takeAll"), func():
			var doc := ""
			var i := 0
			while i < list.size():
				var x: Dictionary = list[i]
				if take.call(x):
					list.remove_at(i)
					if x.has("doc"): doc = x.doc
				else: i += 1
			if doc != "": _show_doc(doc, func(): loot(title, list, take, on_close))
			else: loot(title, list, take, on_close), true)
	_btn(r, Game.t("close"), on_close)

func _show_doc(id: String, back: Callable) -> void:
	_open("doc", back)
	var d: Dictionary = Game.D.DOCS[id]
	_h(Game.L(d.title))
	_scroll_text(Game.L(d.body))
	_btn(_row(), Game.t("back"), back, true)

# ---- tuş takımı
func keypad(on_code: Callable, on_cancel: Callable, code := "", msg := "") -> void:
	_open("keypad", on_cancel)
	_h(Game.t("enterCode"))
	var out := _lbl(code.rpad(4, "·"), 48, GREEN); out.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	modal_box.add_child(out)
	_p(msg, Color(1, 0.55, 0.5)).horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	var grid := GridContainer.new(); grid.columns = 3
	grid.add_theme_constant_override("h_separation", 8); grid.add_theme_constant_override("v_separation", 8)
	var cc := CenterContainer.new(); cc.add_child(grid); modal_box.add_child(cc)
	var press := func(n: String):
		if code.length() < 4: keypad(on_code, on_cancel, code + n)
	for n in ["1", "2", "3", "4", "5", "6", "7", "8", "9"]:
		var nn: String = n
		var b := _btn(grid, n, func(): press.call(nn)); b.custom_minimum_size = Vector2(90, 64)
	var bd := _btn(grid, Game.t("del"), func(): keypad(on_code, on_cancel, code.substr(0, max(0, code.length() - 1)))); bd.custom_minimum_size = Vector2(90, 64)
	var b0 := _btn(grid, "0", func(): press.call("0")); b0.custom_minimum_size = Vector2(90, 64)
	var bo := _btn(grid, Game.t("ok"), func():
		if not on_code.call(code): keypad(on_code, on_cancel, "", Game.t("wrongCode")), true); bo.custom_minimum_size = Vector2(90, 64)
	_btn(_row(), Game.t("back"), on_cancel)
	_p("Klavye: rakamlar, Enter, Backspace" if Game.settings.lang == "tr" else "Keyboard: digits, Enter, Backspace", DIM, 14)
	set_meta("kp", {"code": code, "on_code": on_code, "on_cancel": on_cancel})

func _input(ev: InputEvent) -> void:
	if current == "keypad" and ev is InputEventKey and ev.pressed and not ev.echo:
		var kp: Dictionary = get_meta("kp")
		var c: String = kp.code
		var u := char(ev.unicode) if ev.unicode > 0 else ""
		if u >= "0" and u <= "9" and u.length() == 1:
			if c.length() < 4: Sfx.play("beep", 0.3); keypad(kp.on_code, kp.on_cancel, c + u)
			get_viewport().set_input_as_handled()
		elif ev.keycode == KEY_BACKSPACE:
			keypad(kp.on_code, kp.on_cancel, c.substr(0, max(0, c.length() - 1)))
			get_viewport().set_input_as_handled()
		elif ev.keycode == KEY_ENTER or ev.keycode == KEY_KP_ENTER:
			if not kp.on_code.call(c): keypad(kp.on_code, kp.on_cancel, "", Game.t("wrongCode"))
			get_viewport().set_input_as_handled()

# ---- CIA terminali
func terminal(on_close: Callable, on_ask: Callable, answer := "") -> void:
	_open("terminal", on_close)
	var hb := HBoxContainer.new(); hb.add_theme_constant_override("separation", 16)
	modal_box.add_child(hb)
	var por := _lbl("◉", 56, GREEN); hb.add_child(por)
	var vb := VBoxContainer.new(); hb.add_child(vb)
	vb.add_child(_lbl(Game.t("controlName"), 20, GREEN))
	var ln := _lbl(answer if answer != "" else Game.t("cia_hello"), 18)
	ln.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART; ln.custom_minimum_size = Vector2(600, 0)
	vb.add_child(ln)
	var v := VBoxContainer.new(); modal_box.add_child(v)
	for q in ["1", "2", "3"]:
		var qq: String = q
		var b := _btn(v, "» " + Game.t("cia_q" + q), func():
			if qq == "1": on_ask.call()
			terminal(on_close, on_ask, Game.t("cia_a" + qq)))
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	var bb := _btn(v, "» " + Game.t("cia_bye"), on_close, true); bb.alignment = HORIZONTAL_ALIGNMENT_LEFT

# ---- depo
func depot(on_close: Callable) -> void:
	_open("depot", on_close)
	var G: Dictionary = main.G
	var p: Dictionary = G.p
	_h(Game.t("depot")); _p(Game.t("depotHint"), DIM, 16)
	var cols := HBoxContainer.new(); cols.add_theme_constant_override("separation", 24); modal_box.add_child(cols)
	for side in ["b", "d"]:
		var vb := VBoxContainer.new(); cols.add_child(vb)
		vb.add_child(_lbl(Game.t("bag") if side == "b" else Game.t("depot"), 18, DIM))
		var grid := GridContainer.new(); grid.columns = 4 if side == "b" else 4
		vb.add_child(grid)
		var src: Array = p.bag if side == "b" else G.depot
		var dst: Array = G.depot if side == "b" else p.bag
		for i in src.size():
			var ii: int = i
			_cell(grid, src[i], func():
				if src[ii] == null: return
				var j := dst.find(null)
				if j < 0: toast(Game.t("bagFull")); return
				dst[j] = src[ii]; src[ii] = null
				Sfx.play("pick")
				depot(on_close))
	_btn(_row(), Game.t("close"), on_close, true)

# ---- ölüm ve son
func death(by_inf: bool, has_save: bool) -> void:
	_open("death", func(): pass)
	var h := _h(Game.t("youDied"), RED, 52); h.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	if by_inf: _p(Game.t("infectedDeath")).horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	var r := _row()
	if has_save: _btn(r, Game.t("fromSave"), main.from_save, true)
	_btn(r, Game.t("mainMenu"), main.to_menu)

func end_screen(s: Dictionary) -> void:
	_open("end", func(): pass)
	_h(Game.t("endTitle"))
	_p(Game.t("endSub"), GREEN)
	_p(Game.t("endText"))
	_p("%s: %d\n%s: %d / %d\n%s: %d" % [Game.t("kills"), s.kills, Game.t("docsFound"), s.docs, s.total_docs, Game.t("collFound"), s.coll])
	_p(Game.t("endNext"), Color(0.65, 1, 0.73))
	_btn(_row(), Game.t("mainMenu"), main.to_menu, true)
