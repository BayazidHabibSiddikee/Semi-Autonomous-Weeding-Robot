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
	vec3 earth = texture(loam_color, uv).rgb;
	float luminance = dot(earth, vec3(0.2126, 0.7152, 0.0722));
	earth = mix(vec3(luminance), earth, chroma);
	vec3 tint = mix(vec3(0.84, 0.80, 0.76), vec3(1.12, 1.08, 1.01), patches);
	ALBEDO = earth * tint * brightness;
	NORMAL_MAP = texture(loam_normal, uv).rgb;
	NORMAL_MAP_DEPTH = relief;
	ROUGHNESS = surface_roughness;
}
