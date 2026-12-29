shader_type spatial;

uniform sampler2D loam_color : source_color, repeat_enable, filter_linear_mipmap;
uniform sampler2D loam_normal : hint_normal, repeat_enable, filter_linear_mipmap;
uniform sampler2D variation : repeat_enable, filter_linear_mipmap;
uniform float brightness = 1.0;
uniform float chroma = 1.0;
uniform float surface_roughness = 0.98;
uniform float relief = 0.75;
varying vec3 world_position;

void vertex() {
	world_position = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	// World coordinates keep the soil continuous across the banks and ridges.
	vec2 uv = world_position.xz / 1.65;
	float patches = texture(variation, world_position.xz / 7.3).r;
	// Rotate the second tile so long beds do not show the same stamped clods.
	vec2 alternate_uv = vec2(-uv.y, uv.x) * 0.79 + vec2(0.37, 0.19);
	float blend = smoothstep(0.25, 0.75, patches) * 0.6;
	vec3 earth = mix(texture(loam_color, uv).rgb, texture(loam_color, alternate_uv).rgb, blend);
	float luminance = dot(earth, vec3(0.2126, 0.7152, 0.0722));
	earth = mix(vec3(luminance), earth, chroma);
	vec3 tint = mix(vec3(0.84, 0.80, 0.76), vec3(1.12, 1.08, 1.01), patches);
	ALBEDO = earth * tint * brightness;
	vec3 alternate_normal = texture(loam_normal, alternate_uv).rgb;
	alternate_normal.xy = vec2(alternate_normal.y, 1.0 - alternate_normal.x);
	NORMAL_MAP = mix(texture(loam_normal, uv).rgb, alternate_normal, blend);
	NORMAL_MAP_DEPTH = relief;
	ROUGHNESS = clamp(surface_roughness - (1.0 - patches) * 0.045, 0.65, 1.0);
}
