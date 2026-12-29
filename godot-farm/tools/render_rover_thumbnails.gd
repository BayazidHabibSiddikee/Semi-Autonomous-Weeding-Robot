extends SceneTree
## Bake the same assemblies shown in the workshop into lightweight catalog art.
const Parts := preload("res://rover_parts.gd")
const Career := preload("res://farm_state.gd")

func _initialize() -> void:
	call_deferred("render")

func render() -> void:
	var viewport := SubViewport.new()
	viewport.size = Vector2i(192,144)
	viewport.own_world_3d = true
	viewport.transparent_bg = true
	viewport.msaa_3d = Viewport.MSAA_2X
	viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(viewport)
	var environment := Environment.new()
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color("#e7eedf")
	environment.ambient_light_energy = 0.85
	var world := WorldEnvironment.new()
	world.environment = environment
	viewport.add_child(world)
	var light := DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-48,-35,0)
	light.light_energy = 1.1
	viewport.add_child(light)
	var camera := Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 0.74
	camera.position = Vector3(-2,1.6,2.2)
	viewport.add_child(camera)
	camera.look_at(Vector3.ZERO)
	camera.current = true
	var career := Career.new()
	for job in range(3):
		var model := Node3D.new()
		viewport.add_child(model)
		Parts.assembly(model,career.starter_blueprint(job),"slate")
		await RenderingServer.frame_post_draw
		await RenderingServer.frame_post_draw
		var names := ["water","harvest","seed"]
		viewport.get_texture().get_image().save_png("res://assets/rover-" + names[job] + ".png")
		viewport.remove_child(model)
		model.queue_free()
	quit()
