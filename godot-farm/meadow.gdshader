shader_type spatial;

uniform sampler2D meadow_color : source_color, repeat_enable, filter_linear_mipmap;
uniform sampler2D meadow_normal : hint_normal, repeat_enable, filter_linear_mipmap;
uniform sampler2D meadow_variation : repeat_enable, filter_linear_mipmap;
uniform vec4 tint : source_color = vec4(1.0);
uniform float surface_roughness = 0.96;
uniform float surface_relief = 0.78;
uniform float patch_strength = 1.0;
varying vec3 world_position;

void vertex() {
	world_position = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec2 detail_uv = world_position.xz / 3.75;
	// Broad patches break up the small repeating grass tile.
	float patch = texture(meadow_variation, world_position.xz / 31.0).r;
	float small_patch = texture(meadow_variation, vec2(world_position.x - world_position.z, world_position.x + world_position.z) / 8.7).r;
	// Damp hollows stay cool; exposed high spots dry to a warmer straw tone.
	float moisture = smoothstep(0.26, 0.74, patch);
	vec3 patch_tint = mix(vec3(0.61, 0.75, 0.62), vec3(1.30, 1.16, 0.90), moisture);
	patch_tint *= mix(vec3(0.86, 0.91, 0.85), vec3(1.12, 1.08, 1.02), small_patch);
	// A second, rotated sample breaks up the tile grid in the open pasture.
	vec2 alternate_uv = vec2(-detail_uv.y, detail_uv.x) * 0.83 + vec2(0.31, 0.67);
	float blend = smoothstep(0.27, 0.73, patch) * 0.62;
	vec3 base_color = texture(meadow_color, detail_uv).rgb;
	vec3 alternate_color = texture(meadow_color, alternate_uv).rgb;
	ALBEDO = mix(base_color, alternate_color, blend) * tint.rgb * mix(vec3(1.0), patch_tint, patch_strength);
	vec3 base_normal = texture(meadow_normal, detail_uv).rgb;
	vec3 alternate_normal = texture(meadow_normal, alternate_uv).rgb;
	alternate_normal.xy = vec2(alternate_normal.y, 1.0 - alternate_normal.x);
	NORMAL_MAP = mix(base_normal, alternate_normal, blend);
	NORMAL_MAP_DEPTH = surface_relief;
	ROUGHNESS = surface_roughness;
}
