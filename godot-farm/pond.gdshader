shader_type spatial;
render_mode cull_disabled;

uniform vec4 deep_color : source_color = vec4(0.19, 0.31, 0.27, 1.0);
uniform vec4 shore_color : source_color = vec4(0.34, 0.37, 0.25, 1.0);
uniform vec4 sky_color : source_color = vec4(0.66, 0.78, 0.80, 1.0);
uniform float wind : hint_range(0.0, 1.0) = 0.45;
uniform float rain : hint_range(0.0, 1.0) = 0.0;
varying vec3 local_position;

vec2 cell_random(vec2 cell) {
	return fract(sin(vec2(dot(cell, vec2(127.1, 311.7)),
		 dot(cell, vec2(269.5, 183.3)))) * 43758.5453);
}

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
	// Rain rings stay inside their cells and fade before the next impact.
	if (rain > 0.01) {
		vec2 grid = p / 0.38;
		vec2 random = cell_random(floor(grid));
		vec2 cell = fract(grid);
		vec2 delta = cell - mix(vec2(0.30), vec2(0.70), random);
		float distance_to_drop = length(delta);
		float age = fract(TIME * 0.85 + random.x + random.y);
		float ring = distance_to_drop - age * 0.27;
		float envelope = smoothstep(0.0, 0.12, age) * (1.0 - age);
		float wave = sin(ring * 95.0) * exp(-abs(ring) * 32.0);
		float edge = smoothstep(0.0, 0.06, min(min(cell.x, cell.y), min(1.0-cell.x, 1.0-cell.y)));
		slope += delta / max(distance_to_drop, 0.001) * wave * envelope * edge * rain * 0.23;
	}
	vec3 world_normal = normalize(vec3(-slope.x, 1.0, -slope.y));
	NORMAL = normalize((VIEW_MATRIX * vec4(world_normal, 0.0)).xyz);
	float shore = smoothstep(0.56, 0.95, length(p / vec2(1.65, 1.05)));
	float fresnel = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 4.0);
	vec3 water = mix(deep_color.rgb, shore_color.rgb, shore * 0.75);
	ALBEDO = mix(water, sky_color.rgb, fresnel * 0.38);
	ROUGHNESS = mix(0.24, 0.38, wind);
	METALLIC = 0.08;
}
