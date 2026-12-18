# Oyun genelinde ortak: veri, metinler, ayarlar, tuşlar, kayıt.
extends Node

const SAVE_PATH := "user://save.json"
const SET_PATH := "user://settings.json"

var D := {}        # data.json (harita, eşyalar, belgeler...)
var S := {}        # i18n: S, LINES, MUTTER
var TILE := 2.0
var settings := {"lang": "tr", "vol": 80, "quality": "ultra", "mouse_aim": true}

func _ready() -> void:
	D = _json("res://data/data.json")
	S = _json("res://data/i18n.json")
	TILE = float(D.TILE)
	var s = _read(SET_PATH)
	if s is Dictionary:
		settings.merge(s, true)
	_setup_input()

func _json(path: String):
	var f := FileAccess.open(path, FileAccess.READ)
	return JSON.parse_string(f.get_as_text())

func _read(path: String):
	if not FileAccess.file_exists(path):
		return null
	var f := FileAccess.open(path, FileAccess.READ)
	return JSON.parse_string(f.get_as_text())

func _write(path: String, v) -> void:
	var f := FileAccess.open(path, FileAccess.WRITE)
	f.store_string(JSON.stringify(v))

# --- metinler
func t(k: String):
	var lang: String = settings.lang
	var tbl: Dictionary = S.S.get(lang, S.S.tr)
	if tbl.has(k):
		return tbl[k]
	return S.S.tr.get(k, k)

func L(obj) -> String:
	if obj == null:
		return ""
	if obj is Dictionary:
		return str(obj.get(settings.lang, obj.get("tr", "")))
	return str(obj)

func line(key: String):
	return S.LINES.get(key)

# --- kayıt
func has_save() -> bool:
	return FileAccess.file_exists(SAVE_PATH)

func load_save():
	return _read(SAVE_PATH)

func store_save(s: Dictionary) -> void:
	_write(SAVE_PATH, s)

func delete_save() -> void:
	if has_save():
		DirAccess.remove_absolute(ProjectSettings.globalize_path(SAVE_PATH))

func save_settings() -> void:
	_write(SET_PATH, settings)
	Sfx.set_volume(settings.vol / 100.0)

# --- tuşlar (klavye + fare + oyun kolu)
func _key(action: String, keys: Array) -> void:
	if not InputMap.has_action(action):
		InputMap.add_action(action)
	for k in keys:
		var ev
		if k is int and k < 0:
			ev = InputEventMouseButton.new()
			ev.button_index = -k
		elif k is String and k.begins_with("joy"):
			ev = InputEventJoypadButton.new()
			ev.button_index = int(k.substr(3))
		else:
			ev = InputEventKey.new()
			ev.physical_keycode = k
		InputMap.action_add_event(action, ev)

func _setup_input() -> void:
	_key("move_up", [KEY_W, KEY_UP])
	_key("move_down", [KEY_S, KEY_DOWN])
	_key("move_left", [KEY_A, KEY_LEFT])
	_key("move_right", [KEY_D, KEY_RIGHT])
	_key("fire", [-MOUSE_BUTTON_LEFT, "joy10"])
	_key("aim", [-MOUSE_BUTTON_RIGHT, "joy9"])
	_key("reload", [KEY_R, "joy2"])
	_key("swap", [KEY_Q, "joy3"])
	_key("light", [KEY_F, "joy11"])
	_key("act", [KEY_E, "joy0"])
	_key("quick1", [KEY_1])
	_key("quick2", [KEY_2])
	_key("bag", [KEY_TAB, KEY_I, "joy4"])
	_key("pause", [KEY_ESCAPE, "joy6"])
	_key("run", [KEY_SHIFT])
