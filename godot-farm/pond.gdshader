shader_type spatial;
render_mode cull_disabled;

uniform vec4 deep_color : source_color = vec4(0.16, 0.37, 0.38, 1.0);
uniform vec4 shore_color : source_color = vec4(0.36, 0.43, 0.32, 1.0);
uniform vec4 sky_color : source_color = vec4(0.66, 0.78, 0.80, 1.0);
uniform float wind : hint_range(0.0, 1.0) = 0.45;
varying vec3 local_position;

void vertex() {
	local_position = VERTEX;
}

void fragment() {
	// Two crossing waves break up the highlight without a reflection pass.
	vec2 p = local_position.xz;
	float wave_a = dot(p, vec2(8.0, 3.0)) + TIME * 1.5;
	float wave_b = dot(p, vec2(-4.0, 13.0)) - TIME * 1.1;
	vec2 slope = (vec2(8.0, 3.0) * cos(wave_a) * 0.005
		+ vec2(-4.0, 13.0) * cos(wave_b) * 0.0025) * wind;
	vec3 world_normal = normalize(vec3(-slope.x, 1.0, -slope.y));
	NORMAL = normalize((VIEW_MATRIX * vec4(world_normal, 0.0)).xyz);
	float shore = smoothstep(0.56, 0.95, length(p / vec2(1.65, 1.05)));
	float fresnel = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 4.0);
	vec3 water = mix(deep_color.rgb, shore_color.rgb, shore * 0.75);
	ALBEDO = mix(water, sky_color.rgb, fresnel * 0.38);
	ROUGHNESS = mix(0.24, 0.38, wind);
	METALLIC = 0.08;
}
