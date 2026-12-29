shader_type spatial;

uniform sampler2D meadow_color : source_color, repeat_enable, filter_linear_mipmap;
uniform sampler2D meadow_normal : hint_normal, repeat_enable, filter_linear_mipmap;
uniform sampler2D meadow_variation : repeat_enable, filter_linear_mipmap;
uniform vec4 tint : source_color = vec4(1.0);
uniform float surface_roughness = 0.96;
varying vec3 world_position;

void vertex() {
	world_position = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec2 detail_uv = world_position.xz / 3.75;
	// Broad patches break up the small repeating grass tile.
	float patch = texture(meadow_variation, world_position.xz / 31.0).r;
	float small_patch = texture(meadow_variation, vec2(world_position.x - world_position.z, world_position.x + world_position.z) / 8.7).r;
	vec3 patch_tint = mix(vec3(0.69, 0.82, 0.69), vec3(1.19, 1.10, 0.90), patch);
	patch_tint *= mix(vec3(0.91, 0.94, 0.90), vec3(1.07, 1.05, 1.02), small_patch);
	ALBEDO = texture(meadow_color, detail_uv).rgb * tint.rgb * patch_tint;
	NORMAL_MAP = texture(meadow_normal, detail_uv).rgb;
	NORMAL_MAP_DEPTH = 0.45;
	ROUGHNESS = surface_roughness;
}
