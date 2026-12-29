shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never;

void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	ALBEDO = vec3(0.07, 0.09, 0.035);
	ALPHA = 0.32 * (1.0 - smoothstep(0.45, 1.0, length(p)));
}
