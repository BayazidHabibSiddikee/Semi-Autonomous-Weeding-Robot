shader_type spatial;

uniform sampler2D gravel_color : source_color, repeat_enable, filter_linear_mipmap;
uniform sampler2D gravel_normal : hint_normal, repeat_enable, filter_linear_mipmap;
uniform sampler2D meadow_color : source_color, repeat_enable, filter_linear_mipmap;
uniform sampler2D meadow_normal : hint_normal, repeat_enable, filter_linear_mipmap;
uniform sampler2D meadow_variation : repeat_enable, filter_linear_mipmap;
uniform vec4 meadow_tint : source_color = vec4(1.0);
uniform float meadow_roughness = 0.96;
uniform vec4 gravel_tint : source_color = vec4(1.0);
uniform float gravel_roughness = 0.96;
uniform float surface_wetness : hint_range(0.0, 1.0) = 0.0;
uniform float yard_back = -7.8;
varying vec3 world_position;

void vertex() {
	world_position = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec2 p = world_position.xz;
	vec2 grass_uv = p / 3.75;
	float patch = texture(meadow_variation, p / 31.0).r;
	float small_patch = texture(meadow_variation, vec2(p.x-p.y, p.x+p.y) / 8.7).r;
	vec3 patch_tint = mix(vec3(0.69, 0.82, 0.69), vec3(1.19, 1.10, 0.90), patch);
	patch_tint *= mix(vec3(0.91, 0.94, 0.90), vec3(1.07, 1.05, 1.02), small_patch);
	vec2 alternate_uv = vec2(-grass_uv.y, grass_uv.x) * 0.83 + vec2(0.31, 0.67);
	float blend = smoothstep(0.27, 0.73, patch) * 0.62;
	vec3 grass = mix(texture(meadow_color, grass_uv).rgb, texture(meadow_color, alternate_uv).rgb, blend);
	grass *= meadow_tint.rgb * patch_tint;
	vec3 grass_normal = texture(meadow_normal, grass_uv).rgb;
	vec3 alt_normal = texture(meadow_normal, alternate_uv).rgb;
	alt_normal.xy = vec2(alt_normal.y, 1.0-alt_normal.x);
	grass_normal = mix(grass_normal, alt_normal, blend);
	// Grass grows into the gravel at the perimeter of the working yard.
	float edge = min(5.6-abs(p.x), min(p.y-yard_back, -4.7-p.y));
	float ragged = texture(meadow_variation, p * 0.71).r;
	float gravel = smoothstep(0.015, 0.48, edge - ragged * 0.19);
	vec2 gravel_uv = p * 0.65;
	vec3 grit = texture(gravel_color, gravel_uv).rgb * gravel_tint.rgb;
	// Damp depressions remain fixed in world space as the camera moves.
	float pockets = smoothstep(0.48, 0.73, 1.0 - ragged);
	float film = smoothstep(0.22, 0.85, surface_wetness) * pockets * gravel * 0.65;
	ALBEDO = mix(grass, grit * (1.0 - film * 0.20), gravel);
	NORMAL_MAP = mix(grass_normal, texture(gravel_normal, gravel_uv).rgb, gravel);
	NORMAL_MAP_DEPTH = mix(0.45, 0.55, gravel) * (1.0 - film * 0.65);
	ROUGHNESS = mix(mix(meadow_roughness, gravel_roughness, gravel), 0.25, film);
	SPECULAR = mix(0.35, 0.55, film);
}
