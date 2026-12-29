extends SceneTree
## Bake the workshop's actual part meshes for the low cost selection cards.
const Parts := preload("res://rover_parts.gd")
const Career := preload("res://farm_state.gd")

func _initialize() -> void:
	call_deferred("render")

func render() -> void:
	var viewport := SubViewport.new()
	viewport.size = Vector2i(160,112)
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
	viewport.add_child(camera)
	camera.current = true
	for category in ["frame","drive","sensor","tool"]:
		for choice in range(Career.PARTS[category].size()):
			var requested := OS.get_cmdline_user_args()
			if not requested.is_empty() and "%s:%d" % [category,choice] not in requested:
				continue
			var model := Node3D.new()
			viewport.add_child(model)
			Parts.instance(model,category,choice,Vector3.ZERO)
			var focus := Vector3.ZERO
			var span := 0.46
			if category == "sensor":
				focus.y = 0.17
				span = 0.34
			elif category == "tool":
				focus = Vector3(-0.17,0.13,0)
				span = 0.37
			camera.size = span
			camera.position = focus + Vector3(-2,1.6,2.2)
			camera.look_at(focus)
			await RenderingServer.frame_post_draw
			await RenderingServer.frame_post_draw
			viewport.get_texture().get_image().save_png("res://assets/part-%s-%d.png" % [category,choice])
			viewport.remove_child(model)
			model.queue_free()
	quit()
