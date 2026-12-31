shader_type spatial;
render_mode cull_disabled;

uniform sampler2D meadow_color : source_color, repeat_enable, filter_linear_mipmap;
uniform sampler2D meadow_normal : hint_normal, repeat_enable, filter_linear_mipmap;
uniform sampler2D variation : repeat_enable, filter_linear_mipmap;
uniform sampler2D gravel_color : source_color, repeat_enable, filter_linear_mipmap;
uniform sampler2D gravel_normal : hint_normal, repeat_enable, filter_linear_mipmap;
uniform vec4 meadow_tint : source_color = vec4(1.0);
uniform vec4 gravel_tint : source_color = vec4(1.0);
uniform float gravel_roughness = 0.98;
uniform float surface_wetness : hint_range(0.0, 1.0) = 0.0;
uniform bool footpath = false;
varying vec3 world_position;

void vertex() {
	world_position = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec2 p = world_position.xz;
	float patch = texture(variation, p / 31.0).r;
	float small_patch = texture(variation, vec2(p.x - p.y, p.x + p.y) / 8.7).r;
	vec3 patch_tint = mix(vec3(0.69, 0.82, 0.69), vec3(1.19, 1.10, 0.90), patch);
	patch_tint *= mix(vec3(0.91, 0.94, 0.90), vec3(1.07, 1.05, 1.02), small_patch);
	vec2 grass_uv = p / 3.75;
	vec2 alternate_uv = vec2(-grass_uv.y, grass_uv.x) * 0.83 + vec2(0.31, 0.67);
	float blend = smoothstep(0.27, 0.73, patch) * 0.62;
	vec3 grass = mix(texture(meadow_color, grass_uv).rgb, texture(meadow_color, alternate_uv).rgb, blend);
	grass *= meadow_tint.rgb * patch_tint;
	float center = 4.1 + 0.10 * sin(p.x * 0.72) + 0.035 * sin(p.x * 2.1);
	float distance_from_center = abs(p.y - center);
	float edge_noise = texture(variation, p / 1.7).r;
	float end_fade = smoothstep(0.0, 0.38, min(p.x + 8.2, 7.4 - p.x));
	float edge = (1.0 - smoothstep(0.66 + edge_noise * 0.09, 0.83 + edge_noise * 0.08, distance_from_center)) * end_fade;
	float rut = 1.0 - smoothstep(0.035, 0.15, abs(distance_from_center - 0.47));
	if (footpath) {
		float shoulder = abs(UV2.x);
		edge = (1.0 - smoothstep(0.55 + edge_noise * 0.10, 0.94, shoulder))
			* smoothstep(0.0, 0.035, min(UV2.y, 1.0 - UV2.y));
		rut = 0.0;
	}
	vec2 gravel_uv = p * 0.45;
	vec3 gravel = texture(gravel_color, gravel_uv).rgb * gravel_tint.rgb;
	gravel *= 1.0 - rut * (0.12 + edge_noise * 0.12);
	// Water gathers in the wheel ruts and low pockets after rain.
	float low_pocket = smoothstep(0.48, 0.73, 1.0 - edge_noise);
	float film = smoothstep(0.22, 0.85, surface_wetness) * low_pocket;
	film *= mix(0.28, 1.0, rut) * edge;
	ALBEDO = mix(grass, gravel * (1.0 - film * 0.22), edge);
	vec3 alternate_normal = texture(meadow_normal, alternate_uv).rgb;
	alternate_normal.xy = vec2(alternate_normal.y, 1.0 - alternate_normal.x);
	vec3 grass_normal = mix(texture(meadow_normal, grass_uv).rgb, alternate_normal, blend);
	vec3 gravel_n = texture(gravel_normal, gravel_uv).rgb;
	NORMAL_MAP = mix(grass_normal, gravel_n, edge);
	NORMAL_MAP_DEPTH = mix(0.45, 0.7, edge) * (1.0 - film * 0.65);
	ROUGHNESS = mix(mix(0.96, gravel_roughness, edge), 0.22, film);
	SPECULAR = mix(0.35, 0.55, film);
}
