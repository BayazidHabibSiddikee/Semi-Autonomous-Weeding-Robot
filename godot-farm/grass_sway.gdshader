shader_type spatial;
render_mode cull_disabled;

uniform float breeze_strength = 0.018;

void vertex() {
	vec3 world = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	// Keep the roots fixed; neighboring blades bend with the same passing gust.
	float tip = smoothstep(0.015, 0.19, VERTEX.y);
	float gust = sin(world.x * 1.7 + world.z * 0.9 + TIME * 1.8);
	float flutter = sin(world.z * 3.1 - TIME * 2.6);
	VERTEX.x += tip * breeze_strength * (gust + 0.25 * flutter);
	VERTEX.z += tip * breeze_strength * 0.32 * gust;
}

void fragment() {
	ALBEDO = COLOR.rgb;
	ROUGHNESS = 0.98;
}
