// Dış zemin: iki kar dokusu + karlı asfalt, maske ile karışım (R: ezilmiş kar, G: yol, B: tekerlek izi)
shader_type spatial;
render_mode diffuse_burley;

uniform sampler2D mask : filter_linear_mipmap, repeat_disable;
uniform vec2 origin;
uniform float size;
uniform sampler2D tex_a : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D nor_a : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D rough_a : hint_roughness_g, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D tex_b : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D nor_b : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D rough_b : hint_roughness_g, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D tex_c : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D nor_c : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D rough_c : hint_roughness_g, filter_linear_mipmap_anisotropic, repeat_enable;

varying vec3 wpos;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec2 w = wpos.xz;
	vec2 uv = (w - origin) / size;
	vec3 m = texture(mask, uv).rgb;
	float n = noise(w * 0.15) * 0.6 + noise(w * 0.6) * 0.4;
	vec2 ua = w * 0.33;
	vec2 uc = w * 0.25;
	vec3 ca = texture(tex_a, ua).rgb;
	vec3 cb = texture(tex_b, ua * 0.8 + 0.37).rgb;
	vec3 cc = texture(tex_c, uc).rgb;
	vec3 na = texture(nor_a, ua).rgb;
	vec3 nb = texture(nor_b, ua * 0.8 + 0.37).rgb;
	vec3 nc = texture(nor_c, uc).rgb;
	float ra = texture(rough_a, ua).g;
	float rb = texture(rough_b, ua * 0.8 + 0.37).g;
	float rc = texture(rough_c, uc).g;
	float kb = smoothstep(0.25, 0.75, n + m.r * 0.6);
	vec3 col = mix(ca, cb * 0.92, kb);
	vec3 nor = mix(na, nb, kb);
	float rough = mix(ra, rb, kb);
	float road = smoothstep(0.35, 0.8, m.g + (n - 0.5) * 0.4);
	col = mix(col, cc * vec3(0.85, 0.87, 0.9), road);
	nor = mix(nor, nc, road);
	rough = mix(rough, rc, road);
	float rut = smoothstep(0.2, 0.6, m.b) * road;
	col *= 1.0 - rut * 0.25;
	rough = mix(rough, 0.35, rut * 0.6);
	ALBEDO = col * vec3(0.93, 0.96, 1.0);
	NORMAL_MAP = nor;
	ROUGHNESS = rough;
	SPECULAR = 0.35;
}
