extends RefCounted
## Low polygon structures shared by the farm and the placement preview.
const Models := preload("res://farm_models.gd")

static var silo_shell: ArrayMesh
static var equipment_meshes: Dictionary = {}
static var crane_base_mesh: ArrayMesh
static var crane_boom_mesh: ArrayMesh
static var worker_body: ArrayMesh
static var worker_arm: ArrayMesh
static var solar_rack_meshes: Dictionary = {}
static var identity_signs: Dictionary = {}

## A small shared worker mesh makes active construction visible from the farm.
static func construction_worker() -> Node3D:
	if worker_body == null:
		worker_body = ArrayMesh.new()
		worker_arm = ArrayMesh.new()
		var unit := BoxMesh.new()
		var head := SphereMesh.new()
		head.radius = 0.105
		head.height = 0.19
		head.radial_segments = 8
		head.rings = 4
		var hat := CylinderMesh.new()
		hat.top_radius = 0.10
		hat.bottom_radius = 0.12
		hat.height = 0.085
		hat.radial_segments = 10
		var clothes := SurfaceTool.new()
		clothes.begin(Mesh.PRIMITIVE_TRIANGLES)
		clothes.set_material(Models.material(Color("#49747b"),0.9))
		for side in [-1,1]:
			_fitting(clothes,unit,Vector3(0.075,0.20,0.075),Vector3(0,0.15,side*0.065))
		_fitting(clothes,unit,Vector3(0.17,0.22,0.20),Vector3(0,0.34,0))
		clothes.commit(worker_body)
		var skin := SurfaceTool.new()
		skin.begin(Mesh.PRIMITIVE_TRIANGLES)
		skin.set_material(Models.material(Color("#b97d54"),0.9))
		skin.append_from(head,0,Transform3D(Basis.IDENTITY,Vector3(0,0.51,0)))
		_fitting(skin,unit,Vector3(0.065,0.15,0.065),Vector3(0,0.33,-0.14))
		skin.commit(worker_body)
		var helmet := SurfaceTool.new()
		helmet.begin(Mesh.PRIMITIVE_TRIANGLES)
		helmet.set_material(Models.material(Color("#e1ad41"),0.65))
		helmet.append_from(hat,0,Transform3D(Basis.IDENTITY,Vector3(0,0.60,0)))
		_fitting(helmet,unit,Vector3(0.26,0.025,0.25),Vector3(0.025,0.56,0))
		helmet.commit(worker_body)
		var arm := SurfaceTool.new()
		arm.begin(Mesh.PRIMITIVE_TRIANGLES)
		arm.set_material(Models.material(Color("#b97d54"),0.9))
		_fitting(arm,unit,Vector3(0.18,0.065,0.065),Vector3(0.08,-0.035,0))
		arm.commit(worker_arm)
		var hammer := SurfaceTool.new()
		hammer.begin(Mesh.PRIMITIVE_TRIANGLES)
		hammer.set_material(Models.material(Color("#667475"),0.65,0.45))
		_fitting(hammer,unit,Vector3(0.035,0.23,0.035),Vector3(0.17,0.025,0))
		_fitting(hammer,unit,Vector3(0.08,0.06,0.15),Vector3(0.17,0.14,0))
		hammer.commit(worker_arm)
	var root := Node3D.new()
	var body := MeshInstance3D.new()
	body.mesh = worker_body
	root.add_child(body)
	var pivot := Node3D.new()
	pivot.name = "Arm"
	pivot.position = Vector3(0.04,0.41,0.12)
	root.add_child(pivot)
	var hand := MeshInstance3D.new()
	hand.mesh = worker_arm
	pivot.add_child(hand)
	return root

## A queued site stores supplies without implying a crew has started work.
static func queued_supplies() -> Node3D:
	var root := Node3D.new()
	var timber := Models.surface(Models.material(Color.WHITE,0.9),"timber-albedo.png","wood-normal.png",0.55)
	for i in range(3):
		Models.box(root,Vector3(0.72,0.09,0.42),Vector3(0,0.02+i*0.09,0),timber)
	return root

## Shared meshes keep active construction sites inexpensive to draw.
static func construction_crane() -> Node3D:
	if crane_base_mesh == null:
		var unit := BoxMesh.new()
		crane_base_mesh = ArrayMesh.new()
		crane_boom_mesh = ArrayMesh.new()
		var yellow := Models.material(Color("#dca844"),0.65,0.25)
		var steel := Models.material(Color("#465556"),0.65,0.55)
		var base := SurfaceTool.new()
		base.begin(Mesh.PRIMITIVE_TRIANGLES)
		base.set_material(yellow)
		_fitting(base,unit,Vector3(0.32,0.10,0.32),Vector3(0,0.15,0))
		for x in [-0.09,0.09]:
			for z in [-0.09,0.09]:
				_fitting(base,unit,Vector3(0.035,1.32,0.035),Vector3(x,0.83,z))
		for y in [0.38,0.72,1.06,1.40]:
			for z in [-0.09,0.09]:
				_fitting(base,unit,Vector3(0.25,0.025,0.025),Vector3(0,y,z),0.55)
		base.commit(crane_base_mesh)
		var boom := SurfaceTool.new()
		boom.begin(Mesh.PRIMITIVE_TRIANGLES)
		boom.set_material(yellow)
		_fitting(boom,unit,Vector3(1.18,0.045,0.045),Vector3(-0.48,0.18,0),-0.34)
		_fitting(boom,unit,Vector3(0.24,0.14,0.20),Vector3(0.13,0,0))
		for i in range(5):
			_fitting(boom,unit,Vector3(0.19,0.025,0.025),Vector3(-0.12-i*0.19,0.04+i*0.066,0),0.65)
		boom.commit(crane_boom_mesh)
		var cable := SurfaceTool.new()
		cable.begin(Mesh.PRIMITIVE_TRIANGLES)
		cable.set_material(steel)
		_fitting(cable,unit,Vector3(0.025,0.63,0.025),Vector3(-1.02,0.07,0))
		_fitting(cable,unit,Vector3(0.10,0.09,0.08),Vector3(-1.02,-0.26,0))
		cable.commit(crane_boom_mesh)
	var root := Node3D.new()
	var base_instance := MeshInstance3D.new()
	base_instance.mesh = crane_base_mesh
	root.add_child(base_instance)
	var pivot := Node3D.new()
	pivot.name = "Boom"
	pivot.position.y = 1.48
	root.add_child(pivot)
	var boom_instance := MeshInstance3D.new()
	boom_instance.mesh = crane_boom_mesh
	pivot.add_child(boom_instance)
	return root

## A single shared mesh catches light across the rolled steel corrugations.
## Four samples per rib keep the silhouette inexpensive on the web.
static func _silo_shell_mesh() -> ArrayMesh:
	if silo_shell != null:
		return silo_shell
	var profile := Models.mineral_values()
	var ribs := clampi(int(profile.get("silo_ribs",14)),4,24)
	var depth := clampf(float(profile.get("silo_rib_depth_mm",9))/1000.0,0.001,0.02)
	var height := 1.55
	var sides := 24
	var rows := ribs * 4
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for row in range(rows):
		for side in range(sides):
			for corner in [Vector2i(0,0),Vector2i(1,0),Vector2i(0,1),
					Vector2i(1,0),Vector2i(1,1),Vector2i(0,1)]:
				var u := float(side+corner.x)/sides
				var v := float(row+corner.y)/rows
				var angle := u*TAU
				var phase := v*TAU*ribs
				var radius := 0.65 + depth*sin(phase)
				var slope := depth*TAU*ribs*cos(phase)/height
				tool.set_normal(Vector3(cos(angle),-slope,sin(angle)).normalized())
				tool.set_uv(Vector2(u*3.0,v*2.0))
				tool.add_vertex(Vector3(radius*cos(angle),0.095+v*height,radius*sin(angle)))
	silo_shell = tool.commit()
	return silo_shell

## Lightweight outline of the first workshop shown before construction unlocks.
static func workshop_outline() -> MeshInstance3D:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	var unit := BoxMesh.new()
	for x in [-0.78,0.78]:
		for z in [-0.66,0.66]:
			_fitting(tool,unit,Vector3(0.07,1.30,0.07),Vector3(x,0.70,z))
	for z in [-0.66,0.66]:
		_fitting(tool,unit,Vector3(1.64,0.07,0.07),Vector3(0,1.33,z),0.10)
	for x in [-0.78,0.78]:
		_fitting(tool,unit,Vector3(0.07,0.07,1.39),Vector3(x,1.33+x*0.10,0))
	_fitting(tool,unit,Vector3(1.95,0.045,1.82),Vector3(0,1.43,0),0.10)
	var ghost := StandardMaterial3D.new()
	ghost.albedo_color = Color(0.89,0.72,0.34,0.35)
	ghost.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	ghost.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	var instance := MeshInstance3D.new()
	instance.mesh = tool.commit()
	instance.material_override = ghost
	instance.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return instance

## A roof ventilator makes active production visible from the farm camera.
## The caller rotates the returned spindle while a batch is running.
static func add_production_vent(root: Node3D) -> Node3D:
	var steel := Models.material(Color("#839799"),0.48,0.6)
	var dark := Models.material(Color("#354c50"),0.65,0.3)
	var brass := Models.material(Color("#d4aa55"),0.5,0.4)
	Models.cylinder(root,0.19,0.22,Vector3(-0.42,1.71,-0.22),dark)
	Models.cylinder(root,0.21,0.045,Vector3(-0.42,1.81,-0.22),steel)
	var spindle := Node3D.new()
	spindle.position = Vector3(-0.42,1.86,-0.22)
	root.add_child(spindle)
	Models.cylinder(spindle,0.065,0.09,Vector3.ZERO,brass)
	for angle in [0.0,PI/2]:
		var blade := Models.box(spindle,Vector3(0.36,0.025,0.065),Vector3.ZERO,steel)
		blade.rotation.y = angle
	return spindle

## A small crate of finished jars at the workshop entrance.
static func add_product_display(root: Node3D, lots: Array, labels: Dictionary) -> void:
	if lots.is_empty():
		return
	var wood := Models.material(Color("#a77b43"),0.9)
	var lid := Models.material(Color("#bf9a51"),0.48,0.35)
	var silver := Models.material(Color("#aab3ae"),0.45,0.6)
	var paper := Models.material(Color("#e6d6ad"),0.9)
	var colors := [Color("#c94b32"),Color("#779c3c"),Color("#dbab3b")]
	Models.box(root,Vector3(0.75,0.10,0.36),Vector3(0,0.13,0.91),wood)
	for i in range(mini(3,lots.size())):
		var mix: Array = lots[i].get("mix",[1,0,0])
		var x := -0.24+float(i)*0.24
		var branded: bool = lots[i].get("pack","") == "branded"
		var label := str(lots[i].get("label","forest"))
		var label_color := Color(label if label.length() == 7 and label.begins_with("#") and Color.html_is_valid(label) else str(labels.get(label,"#40674a")))
		var band := Models.material(label_color,0.8) if branded else paper
		# Match the product bench's ingredient layers on the physical rack.
		var total := 0
		for crop in range(mini(colors.size(),mix.size())):
			total += maxi(0,int(mix[crop]))
		var bottom := 0.18
		if total > 0:
			for crop in range(mini(colors.size(),mix.size())):
				if int(mix[crop]) <= 0:
					continue
				var height := 0.22*float(mix[crop])/float(total)
				var pigment: Color = colors[crop].darkened(0.22) if lots[i].get("process","") == "dried" else colors[crop]
				Models.cylinder(root,0.085,height,Vector3(x,bottom+height*0.5,0.91),Models.material(pigment,0.32))
				bottom += height
		else:
			Models.cylinder(root,0.085,0.22,Vector3(x,0.29,0.91),Models.material(colors[0],0.32))
		Models.cylinder(root,0.087,0.075 if branded else 0.045,Vector3(x,0.29,0.91),band)
		Models.cylinder(root,0.09,0.045,Vector3(x,0.42,0.91),silver if lots[i].get("process","") == "dried" else lid)
	var sign := Label3D.new()
	sign.text = str(lots[0].get("name","Farm blend")).left(14)
	sign.font_size = 32
	sign.pixel_size = 0.0035
	sign.modulate = Color("#f6e4b7")
	sign.outline_size = 5
	sign.position = Vector3(0,0.10,1.105)
	root.add_child(sign)

## Construction advances from foundation to frame to roof. Upgrades keep the
## original building and use an exterior scaffold instead.
static func scaffold(stage: int = 2, upgrading: bool = false) -> Node3D:
	var root := Node3D.new()
	var concrete := Models.mineral_surface(Color("#b7b5a7"))
	var wood := Models.surface(Models.material(Color.WHITE,0.88),"timber-albedo.png","wood-normal.png",0.55)
	var brace := Models.material(Color("#e2b45f"),0.8)
	if not upgrading:
		Models.box(root,Vector3(1.85,0.13,1.65),Vector3(0,0.04,0),concrete)
	if stage == 0:
		# Stacked supplies mark the first phase.
		for i in range(3):
			Models.box(root,Vector3(0.25,0.09,0.58) if upgrading else Vector3(0.58,0.09,0.25),Vector3(1.03 if upgrading else 0,0.15+i*0.09,0),brace)
		return root
	var edge_x := 1.02 if upgrading else 0.80
	var edge_z := 0.87 if upgrading else 0.70
	for x in [-edge_x,edge_x]:
		for z in [-edge_z,edge_z]:
			Models.box(root,Vector3(0.10,1.35,0.10),Vector3(x,0.70,z),wood)
		Models.box(root,Vector3(0.08,0.08,edge_z*2.0+0.05),Vector3(x,0.48,0),wood)
		if stage >= 2:
			Models.box(root,Vector3(0.08,0.08,edge_z*2.0+0.05),Vector3(x,1.12,0),wood)
	for z in [-edge_z,edge_z]:
		Models.box(root,Vector3(edge_x*2.0+0.05,0.08,0.08),Vector3(0,1.12,z),wood)
	if stage >= 2 and not upgrading:
		for z in [-0.65,0,0.65]:
			for side in [-1,1]:
				var beam := Models.box(root,Vector3(0.92,0.07,0.08),Vector3(side*0.40,1.43,z),wood)
				beam.rotation.z = -side*0.28
	elif stage >= 2:
		for x in [-edge_x,edge_x]:
			Models.box(root,Vector3(0.20,0.06,edge_z*2.0),Vector3(x,1.15,0),brace)
	return root

## Show the foundation, installed equipment and final structure in order.
static func construction(kind: String, stage: int, finish: String = "original") -> Node3D:
	if stage >= 2:
		var finished := create(kind,finish)
		finished.add_child(scaffold(2,true))
		return finished
	var root := scaffold(stage)
	var steel := Models.material(Color("#89999a"),0.48,0.65)
	var blue := Models.equipment_material(Color("#487e88"))
	var timber := Models.surface(Models.material(Color.WHITE,0.86),"timber-albedo.png","wood-normal.png",0.55)
	var colors := {"leaf":Color("#668353"),"ochre":Color("#bf913d"),"clay":Color("#a3452d"),"slate":Color("#566c78")}
	var paint := Models.material(colors.get(finish,Color("#487e88")),0.55,0.4)
	if stage == 0:
		Models.box(root,Vector3(0.60,0.27,0.38),Vector3(0,0.25,0.49),timber)
		Models.box(root,Vector3(0.62,0.05,0.40),Vector3(0,0.32,0.49),paint)
		return root
	match kind:
		"workshop":
			Models.cylinder(root,0.33,0.79,Vector3(-0.37,0.48,-0.15),blue)
			Models.cylinder(root,0.35,0.06,Vector3(-0.37,0.89,-0.15),steel)
			Models.box(root,Vector3(0.70,0.12,1.20),Vector3(0.42,0.50,0),timber)
		"irrigation":
			Models.cylinder(root,0.36,1.25,Vector3(0.35,0.75,-0.20),paint)
			Models.cylinder(root,0.38,0.08,Vector3(0.35,1.37,-0.20),steel)
			Models.box(root,Vector3(0.75,0.42,0.62),Vector3(-0.36,0.31,0.21),blue)
		"harvest":
			Models.box(root,Vector3(1.55,0.55,0.12),Vector3(0,0.40,-0.64),timber)
			for side in [-1,1]:
				Models.box(root,Vector3(0.12,0.55,1.38),Vector3(side*0.73,0.40,0),timber)
		"silo":
			Models.cylinder(root,0.65,0.70,Vector3(0,0.44,0),steel)
			for y in [0.20,0.52,0.77]:
				Models.cylinder(root,0.68,0.035,Vector3(0,y,0),paint)
		"nursery":
			for x in [-0.75,0.75]:
				for z in [-0.65,0.65]:
					Models.box(root,Vector3(0.08,1.0,0.08),Vector3(x,0.58,z),steel)
			for z in [-0.42,0,0.42]:
				Models.box(root,Vector3(1.4,0.10,0.33),Vector3(0,0.30,z),paint)
	return root

## Attach a compact, visible fitting to the building's local coordinates.
static func add_module(root: Node3D, module: String, slot: int = 0, kind: String = "") -> void:
	if module.is_empty():
		return
	if module == "solar" and not kind.is_empty():
		_add_solar_array(root,kind)
		return
	if slot > 0:
		var mount := Node3D.new()
		# Front, back, then right side. Keep the third fitting on the
		# workshop perimeter rather than overlapping the back mount.
		mount.rotation.y = PI if slot == 1 else PI / 2.0
		if slot == 2:
			mount.position.x = 0.16
		root.add_child(mount)
		root = mount
	var steel := Models.material(Color("#829392"),0.5,0.65)
	var dark := Models.material(Color("#344849"),0.65,0.3)
	var paint := Models.material(Color("#ce9b45"),0.7,0.2)
	match module:
		"solar":
			Models.cylinder(root,0.055,0.65,Vector3(-0.66,0.42,0.58),steel)
			var panel := Models.box(root,Vector3(0.64,0.06,0.48),Vector3(-0.62,0.78,0.55),dark)
			panel.rotation.x = -0.35
			for i in range(3):
				Models.box(panel,Vector3(0.015,0.008,0.43),Vector3(-0.20+i*0.20,0.034,0),steel)
		"tank":
			Models.cylinder(root,0.23,0.55,Vector3(-0.65,0.39,0.55),steel)
			Models.cylinder(root,0.24,0.05,Vector3(-0.65,0.68,0.55),dark)
		"conveyor":
			Models.box(root,Vector3(0.58,0.12,0.72),Vector3(0,0.28,0.65),dark)
			for i in range(4):
				Models.box(root,Vector3(0.53,0.035,0.045),Vector3(0,0.36,0.37+i*0.18),steel)
			var roller_mount := Node3D.new()
			roller_mount.position = Vector3(0.30,0.29,0.91)
			roller_mount.rotation.z = -PI/2
			root.add_child(roller_mount)
			_fitting_rotor(roller_mount,0.095,steel,paint)
		"sorter":
			Models.box(root,Vector3(0.46,0.45,0.42),Vector3(0,0.44,0.63),paint)
			Models.box(root,Vector3(0.30,0.10,0.05),Vector3(0,0.50,0.86),dark)
		"dryer":
			Models.cylinder(root,0.25,0.14,Vector3(0,0.53,0.64),dark).rotation.x = PI/2
			var fan_mount := Node3D.new()
			fan_mount.position = Vector3(0,0.53,0.73)
			fan_mount.rotation.x = PI/2
			root.add_child(fan_mount)
			_fitting_rotor(fan_mount,0.20,steel,paint)
		"mixer":
			Models.box(root,Vector3(0.50,0.10,0.45),Vector3(0,0.17,0.65),steel)
			Models.cylinder(root,0.22,0.39,Vector3(0,0.40,0.65),dark)
			Models.cylinder(root,0.24,0.06,Vector3(0,0.62,0.65),steel)
			Models.box(root,Vector3(0.14,0.50,0.14),Vector3(-0.22,0.44,0.65),paint)
			Models.box(root,Vector3(0.34,0.12,0.19),Vector3(-0.08,0.72,0.65),paint)
			var mixer_mount := Node3D.new()
			mixer_mount.position = Vector3(0.12,0.70,0.65)
			root.add_child(mixer_mount)
			_fitting_rotor(mixer_mount,0.12,steel,paint)
		"packer":
			Models.box(root,Vector3(0.60,0.10,0.38),Vector3(0.36,0.48,0.72),paint)
			for x in [0.12,0.60]:
				Models.box(root,Vector3(0.06,0.36,0.06),Vector3(x,0.28,0.72),steel)
			for x in [0.20,0.48]:
				Models.box(root,Vector3(0.21,0.23,0.25),Vector3(x,0.65,0.72),dark)
				Models.box(root,Vector3(0.06,0.015,0.25),Vector3(x,0.77,0.72),steel)
		"seed_press":
			Models.box(root,Vector3(0.42,0.08,0.34),Vector3(0,0.18,0.68),steel)
			Models.cylinder(root,0.14,0.28,Vector3(0,0.35,0.68),paint)
			Models.box(root,Vector3(0.30,0.06,0.10),Vector3(0,0.53,0.68),dark)

## Local Y is the shaft axis. Only the rotor turns; its mount stays fixed.
static func _fitting_rotor(mount: Node3D, radius: float, steel: Material, accent: Material) -> void:
	var rotor := Node3D.new()
	rotor.name = "FittingMotion"
	mount.add_child(rotor)
	Models.cylinder(rotor,radius*0.28,0.055,Vector3.ZERO,accent)
	for i in range(3):
		var blade := Models.box(rotor,Vector3(radius*1.65,0.018,radius*0.24),Vector3(0,0.01,0),steel)
		blade.rotation.y = float(i)*PI/3.0

## Solar panels sit clear of the working faces of the other fittings.
## Batch the cell grid into two meshes for inexpensive yard rendering.
static func _add_solar_array(root: Node3D, kind: String) -> void:
	var mounts := {
		"workshop":Vector3(0.25,1.94,0.05),
		"nursery":Vector3(0.41,1.55,0),
		"irrigation":Vector3(-0.43,0.99,0.02),
		"silo":Vector3(0,1.12,0.79)
	}
	var rack := Node3D.new()
	rack.position = mounts.get(kind,Vector3(0,1.2,0))
	rack.rotation.z = -0.48 if kind == "nursery" else (-0.40 if kind == "workshop" else 0.10)
	rack.rotation.x = 1.0 if kind == "silo" else (-0.24 if kind == "irrigation" else 0.0)
	root.add_child(rack)
	var support := 0.50 if kind in ["workshop","irrigation"] else 0.30
	if not solar_rack_meshes.has(support):
		solar_rack_meshes[support] = _solar_meshes(support)
	var meshes: Array = solar_rack_meshes[support]
	for i in range(meshes.size()):
		var part := MeshInstance3D.new()
		part.mesh = meshes[i]
		part.material_override = Models.material(Color("#89999a"),0.48,0.65) if i == 0 else Models.material(Color("#254d6d"),0.28,0.38)
		rack.add_child(part)

## Share the two meshes across farm buildings and live placement previews.
static func _solar_meshes(support: float) -> Array:
	var frame := SurfaceTool.new()
	var cells := SurfaceTool.new()
	frame.begin(Mesh.PRIMITIVE_TRIANGLES)
	cells.begin(Mesh.PRIMITIVE_TRIANGLES)
	var unit := BoxMesh.new()
	_fitting(frame,unit,Vector3(0.80,0.055,0.94),Vector3.ZERO)
	for x in [-0.28,0.28]:
		_fitting(frame,unit,Vector3(0.055,support,0.055),Vector3(x,-support*0.5,0))
	for x in range(3):
		for z in range(4):
			_fitting(cells,unit,Vector3(0.235,0.018,0.205),Vector3((x-1)*0.253,0.035,(z-1.5)*0.224))
	return [frame.commit(),cells.commit()]

## A physical sign gives a named design its identity in the yard.
## A small enamel sign gives each building a recognizable silhouette at close
## range. The rim, face and raised pictogram share one cached mesh per type.
static func add_identity_sign(root: Node3D, kind: String) -> void:
	# Each stroke is a pair of points in the sign's face plane.
	var patterns := {
		"irrigation":[[Vector2(0,0.15),Vector2(-0.12,-0.02)],[Vector2(-0.12,-0.02),Vector2(-0.08,-0.12)],
			[Vector2(-0.08,-0.12),Vector2(0.08,-0.12)],[Vector2(0.08,-0.12),Vector2(0.12,-0.02)],[Vector2(0.12,-0.02),Vector2(0,0.15)]],
		"harvest":[[Vector2(0,-0.14),Vector2(0,0.14)],[Vector2(0,-0.02),Vector2(-0.12,0.06)],
			[Vector2(0,0.04),Vector2(-0.09,0.13)],[Vector2(0,-0.02),Vector2(0.12,0.06)],[Vector2(0,0.04),Vector2(0.09,0.13)]],
		"silo":[[Vector2(-0.12,-0.12),Vector2(0.12,-0.12)],[Vector2(-0.12,-0.12),Vector2(-0.12,0.07)],
			[Vector2(0.12,-0.12),Vector2(0.12,0.07)],[Vector2(-0.12,0.07),Vector2(0,0.15)],
			[Vector2(0,0.15),Vector2(0.12,0.07)],[Vector2(-0.12,0),Vector2(0.12,0)]],
		"workshop":[[Vector2(-0.09,-0.12),Vector2(0.09,-0.12)],[Vector2(-0.09,-0.12),Vector2(-0.09,0.07)],
			[Vector2(0.09,-0.12),Vector2(0.09,0.07)],[Vector2(-0.12,0.07),Vector2(0.12,0.07)],
			[Vector2(-0.07,0.13),Vector2(0.07,0.13)],[Vector2(-0.09,-0.02),Vector2(0.09,-0.02)]],
		"nursery":[[Vector2(0,-0.14),Vector2(0,0.08)],[Vector2(0,-0.01),Vector2(-0.13,0.10)],
			[Vector2(-0.13,0.10),Vector2(-0.04,0.10)],[Vector2(0,0.02),Vector2(0.13,0.14)],
			[Vector2(0.13,0.14),Vector2(0.05,0.14)]]
	}
	if not patterns.has(kind):
		return
	if not identity_signs.has(kind):
		var unit := BoxMesh.new()
		var rim := SurfaceTool.new()
		var face := SurfaceTool.new()
		var emblem := SurfaceTool.new()
		for tool in [rim,face,emblem]:
			tool.begin(Mesh.PRIMITIVE_TRIANGLES)
		rim.set_material(Models.material(Color("#bd995e"),0.72,0.22))
		face.set_material(Models.material(Color("#294b3c"),0.82))
		var inks := {"irrigation":"#8ed6e1","harvest":"#f2c966","silo":"#e4cb8b","workshop":"#f2b573","nursery":"#a8d675"}
		emblem.set_material(Models.material(Color(str(inks[kind])),0.75))
		_fitting(rim,unit,Vector3(0.62,0.40,0.055),Vector3.ZERO)
		_fitting(face,unit,Vector3(0.56,0.34,0.026),Vector3(0,0,0.034))
		for stroke in patterns[kind]:
			var start: Vector2 = stroke[0]
			var end: Vector2 = stroke[1]
			var direction := end-start
			var middle := (start+end)*0.5
			_fitting(emblem,unit,Vector3(direction.length()+0.014,0.027,0.018),
				Vector3(middle.x,middle.y,0.055),direction.angle())
		var mesh := ArrayMesh.new()
		rim.commit(mesh)
		face.commit(mesh)
		emblem.commit(mesh)
		identity_signs[kind] = mesh
	var sign := MeshInstance3D.new()
	sign.mesh = identity_signs[kind]
	var mounts := {
		"irrigation":Vector3(-0.36,0.68,0.83),
		"harvest":Vector3(0,1.12,0.79),
		"silo":Vector3(0.38,1.42,0.65),
		"workshop":Vector3(0,1.36,0.94),
		"nursery":Vector3(0,1.14,0.76)
	}
	sign.scale = Vector3(0.82,0.82,0.82)
	sign.position = mounts[kind]
	root.add_child(sign)

static func add_nameplate(root: Node3D, kind: String, title: String) -> void:
	var name_text := title.strip_edges().replace("\n"," ").left(32)
	if name_text.is_empty():
		return
	var height := 0.68 if kind == "irrigation" else (0.79 if kind == "silo" else 1.03)
	var depth := 0.88 if kind in ["workshop","irrigation"] else 0.76
	var rim := Models.material(Color("#b79862"),0.75,0.15)
	var face := Models.material(Color("#304b40"),0.8)
	Models.box(root,Vector3(1.22,0.30,0.065),Vector3(0,height,depth),rim)
	Models.box(root,Vector3(1.15,0.24,0.025),Vector3(0,height,depth+0.04),face)
	var lettering := Label3D.new()
	lettering.text = name_text
	lettering.font_size = 24
	lettering.pixel_size = minf(0.0035,1.05/maxf(1.0,float(name_text.length())*14.0))
	lettering.modulate = Color("#fff0bd")
	lettering.position = Vector3(0,height,depth+0.057)
	root.add_child(lettering)

static func create(kind: String, finish: String = "original", level: int = 1) -> Node3D:
	var root := Node3D.new()
	var concrete := Models.mineral_surface(Color("#8e9183"))
	var wood := Models.surface(Models.material(Color.WHITE,0.86),"timber-albedo.png","wood-normal.png",0.55)
	var trim := Models.surface(Models.material(Color("#b6a18a"),0.88),"timber-albedo.png","wood-normal.png",0.55)
	var steel := Models.galvanized_surface(Color("#89999a"))
	var roof := Models.surface(Models.material(Color.WHITE,0.66,0.18),"roof-red-albedo.png","roof-normal.png",0.4)
	if kind == "harvest" and finish == "original":
		# Keep the harvest shed legible beside the red workshop roof.
		roof = Models.material(Color("#b48c43"),0.68,0.22)
		roof.normal_enabled = true
		roof.normal_texture = load("res://assets/roof-normal.png") as Texture2D
		roof.normal_scale = 0.4
		roof.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	var blue := Models.equipment_material(Color("#487e88"))
	var finishes := {"leaf":Color("#668353"),"ochre":Color("#bf913d"),"clay":Color("#a3452d"),"slate":Color("#566c78")}
	var accent := steel
	if finishes.has(finish) or (finish.begins_with("#") and Color.html_is_valid(finish)):
		var color: Color = finishes[finish] if finishes.has(finish) else Color.html(finish)
		blue = Models.equipment_material(color)
		accent = Models.equipment_material(color)
		# Painted sheet metal keeps the folded surface relief. The original
		# red albedo would shift every finish toward brown when multiplied.
		roof = Models.material(color,0.66,0.18)
		roof.normal_enabled = true
		roof.normal_texture = load("res://assets/roof-normal.png") as Texture2D
		roof.normal_scale = 0.4
		roof.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	Models.box(root,Vector3(1.85,0.13,1.65),Vector3(0,0.04,0),concrete)
	match kind:
		"nursery":
			_add_nursery(root,steel,accent)
		"irrigation":
			Models.box(root,Vector3(0.75,0.42,0.62),Vector3(-0.36,0.31,0.21),blue)
			# Raised tank, pressure pump and domed cap read as a water station
			# from the farm camera. Leave the pipework visible below the tank.
			var tank_paint := Models.equipment_material(Color("#659eac"))
			Models.cylinder(root,0.36,0.96,Vector3(0.35,0.99,-0.20),tank_paint)
			Models.cylinder(root,0.38,0.08,Vector3(0.35,1.47,-0.20),steel)
			var cap := CylinderMesh.new()
			cap.top_radius = 0.10
			cap.bottom_radius = 0.38
			cap.height = 0.18
			cap.radial_segments = 16
			var cap_mesh := MeshInstance3D.new()
			cap_mesh.mesh = cap
			cap_mesh.material_override = tank_paint
			cap_mesh.position = Vector3(0.35,1.59,-0.20)
			root.add_child(cap_mesh)
			Models.cylinder(root,0.09,0.10,Vector3(0.35,1.71,-0.20),steel)
			for y in [0.56,0.88,1.28]:
				Models.cylinder(root,0.37,0.045,Vector3(0.35,y,-0.20),steel)
			Models.box(root,Vector3(0.16,0.16,0.65),Vector3(-0.17,0.28,-0.22),steel)
			Models.box(root,Vector3(0.22,0.07,0.22),Vector3(-0.38,0.56,0.21),roof)
		"harvest":
			Models.box(root,Vector3(1.55,0.12,1.4),Vector3(0,0.15,0),wood)
			Models.box(root,Vector3(1.55,0.94,0.12),Vector3(0,0.68,-0.64),wood)
			for side in [-1,1]:
				Models.box(root,Vector3(0.12,0.94,1.38),Vector3(side*0.73,0.68,0),wood)
				Models.box(root,Vector3(0.12,1.03,0.12),Vector3(side*0.73,0.70,0.64),trim)
				var panel := Models.box(root,Vector3(0.94,0.10,1.65),Vector3(side*0.39,1.25,0),roof)
				panel.rotation.z = -side*0.35
			Models.box(root,Vector3(0.05,0.72,0.04),Vector3(-0.58,0.57,0.70),trim)
		"silo":
			var shell := MeshInstance3D.new()
			shell.mesh = _silo_shell_mesh()
			shell.material_override = Models.galvanized_surface(Color("#a6b1ae"))
			root.add_child(shell)
			for y in [0.30,0.62,0.94,1.26,1.58]:
				Models.cylinder(root,0.675,0.035,Vector3(0,y,0),steel)
			var cap := CylinderMesh.new()
			cap.top_radius = 0.04
			cap.bottom_radius = 0.68
			cap.height = 0.40
			var mesh := MeshInstance3D.new()
			mesh.mesh = cap
			mesh.material_override = accent
			mesh.position.y = 1.83
			root.add_child(mesh)
			_add_silo_roof_seams(root,steel)
			Models.box(root,Vector3(0.25,0.35,0.16),Vector3(0,0.35,0.63),trim)
		"workshop":
			# Open sided packing shed with a mixing drum and a loading table.
			for x in [-0.78,0.78]:
				for z in [-0.66,0.66]:
					Models.box(root,Vector3(0.09,1.32,0.09),Vector3(x,0.72,z),trim)
			# A pitched roof gives the workshop a distinct silhouette on the map.
			for side in [-1,1]:
				var roof_panel := Models.box(root,Vector3(1.12,0.09,1.88),Vector3(side*0.48,1.54,0),roof)
				roof_panel.rotation.z = -side*0.40
			Models.cylinder(root,0.33,0.79,Vector3(-0.37,0.48,-0.15),blue)
			Models.cylinder(root,0.35,0.06,Vector3(-0.37,0.89,-0.15),steel)
			Models.cylinder(root,0.13,0.10,Vector3(-0.37,0.97,-0.15),accent)
			Models.box(root,Vector3(0.70,0.12,1.20),Vector3(0.42,0.50,0),wood)
			for z in [-0.43,0.43]:
				Models.box(root,Vector3(0.09,0.40,0.09),Vector3(0.42,0.27,z),steel)
			Models.box(root,Vector3(0.38,0.25,0.43),Vector3(0.42,0.68,0.21),accent)

	if kind != "nursery":
		_add_details(root,kind,trim,steel,roof)
		_add_operating_equipment(root,kind,steel,blue,trim)
	_add_upgrade_details(root,kind,level,steel,blue)
	return root

## Batch the frame, roof panels and seedlings to keep the greenhouse light.
static func _add_nursery(root: Node3D, steel: Material, accent: Material) -> void:
	var frame := SurfaceTool.new()
	var glass := SurfaceTool.new()
	var plants := SurfaceTool.new()
	for tool in [frame,glass,plants]:
		tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	var unit := BoxMesh.new()
	for x in [-0.78,0.78]:
		for z in [-0.66,0,0.66]:
			_fitting(frame,unit,Vector3(0.065,1.10,0.065),Vector3(x,0.61,z))
		_fitting(frame,unit,Vector3(0.07,0.07,1.42),Vector3(x,1.15,0))
	for side in [-1,1]:
		for z in [-0.69,0,0.69]:
			_fitting(frame,unit,Vector3(0.98,0.045,0.045),Vector3(side*0.39,1.405,z),-side*0.48)
		_fitting(glass,unit,Vector3(0.90,0.045,1.40),Vector3(side*0.39,1.37,0),-side*0.48)
		_fitting(glass,unit,Vector3(0.035,0.28,1.30),Vector3(side*0.78,0.97,0))
		_fitting(frame,unit,Vector3(0.05,0.05,1.40),Vector3(side*0.78,0.82,0))
	_fitting(frame,unit,Vector3(0.07,0.07,1.48),Vector3(0,1.60,0))
	for z in [-0.44,0,0.44]:
		_fitting(frame,unit,Vector3(1.35,0.14,0.33),Vector3(0,0.30,z))
		for x in [-0.50,-0.25,0,0.25,0.50]:
			_fitting(plants,unit,Vector3(0.035,0.17,0.035),Vector3(x,0.43,z))
			_fitting(plants,unit,Vector3(0.13,0.045,0.07),Vector3(x-0.045,0.49,z),-0.55)
			_fitting(plants,unit,Vector3(0.13,0.045,0.07),Vector3(x+0.045,0.51,z),0.55)
	var glazing := Models.material(Color(0.55,0.77,0.68,0.42),0.27,0.12)
	glazing.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	for batch in [[frame,steel],[glass,glazing],[plants,Models.material(Color("#69a343"),0.85)]]:
		var tool: SurfaceTool = batch[0]
		var part := MeshInstance3D.new()
		part.mesh = tool.commit()
		part.material_override = batch[1]
		root.add_child(part)

## Reuse the same batched machinery meshes in the yard and placement previews.
## The front of each structure faces +Z.
static func _add_operating_equipment(root: Node3D, kind: String, steel: Material, accent: Material, timber: Material) -> void:
	if not equipment_meshes.has(kind):
		var metal := SurfaceTool.new()
		var paint := SurfaceTool.new()
		var wood := SurfaceTool.new()
		for tool in [metal,paint,wood]:
			tool.begin(Mesh.PRIMITIVE_TRIANGLES)
		var box := BoxMesh.new()
		match kind:
			"workshop":
				# Mixing vessel bands, a feed pipe and a control panel.
				for y in [0.36,0.70]:
					_fitting(metal,box,Vector3(0.48,0.035,0.035),Vector3(-0.37,y,0.15))
				_fitting(metal,box,Vector3(0.08,0.42,0.08),Vector3(-0.63,0.42,0.17))
				_fitting(paint,box,Vector3(0.32,0.23,0.10),Vector3(-0.37,0.49,0.22))
				for x in [-0.46,-0.35,-0.24]:
					_fitting(metal,box,Vector3(0.055,0.055,0.045),Vector3(x,0.52,0.29))
				# Slatted packing trays on the work table.
				for z in [-0.40,-0.24,-0.08]:
					_fitting(wood,box,Vector3(0.46,0.045,0.10),Vector3(0.42,0.59,z))
			"irrigation":
				# Motor cooling fins and a pressure manifold.
				for i in range(5):
					_fitting(metal,box,Vector3(0.045,0.30,0.47),Vector3(-0.65+i*0.14,0.34,0.21))
				_fitting(metal,box,Vector3(0.72,0.09,0.09),Vector3(-0.29,0.22,0.59))
				for x in [-0.54,-0.22]:
					_fitting(paint,box,Vector3(0.16,0.055,0.055),Vector3(x,0.34,0.59))
				_fitting(metal,box,Vector3(0.10,0.20,0.10),Vector3(0.35,0.24,0.32))
			"harvest":
				# A short roller table and slatted bins in the open shed.
				for x in [-0.33,0.33]:
					_fitting(metal,box,Vector3(0.07,0.09,0.72),Vector3(x,0.33,0.40))
				var roller := CylinderMesh.new()
				roller.top_radius = 0.055
				roller.bottom_radius = 0.055
				roller.height = 0.63
				roller.radial_segments = 8
				roller.rings = 0
				for z in [0.12,0.29,0.46,0.63]:
					metal.append_from(roller,0,Transform3D(Basis(Vector3.BACK,PI/2),Vector3(0,0.37,z)))
				for y in [0.24,0.36,0.48]:
					_fitting(wood,box,Vector3(0.35,0.075,0.38),Vector3(-0.48,y,-0.26))
			"silo":
				# Outlet chute and inspection hatch below the ladder.
				_fitting(metal,box,Vector3(0.32,0.10,0.30),Vector3(0.42,0.23,0.54))
				_fitting(paint,box,Vector3(0.23,0.16,0.08),Vector3(0.42,0.34,0.64))
		var built_meshes: Array = []
		var tools := [metal,paint,wood]
		for i in range(tools.size()):
			if i == 2 and kind not in ["workshop","harvest"]:
				built_meshes.append(null)
				continue
			var tool: SurfaceTool = tools[i]
			var mesh: ArrayMesh = tool.commit()
			built_meshes.append(mesh if mesh != null and mesh.get_surface_count() > 0 else null)
		equipment_meshes[kind] = built_meshes
	var materials := [steel,accent,timber]
	var meshes: Array = equipment_meshes[kind]
	for i in range(meshes.size()):
		if meshes[i] == null:
			continue
		var part := MeshInstance3D.new()
		part.mesh = meshes[i]
		part.material_override = materials[i]
		root.add_child(part)

## Folded roof seams share one draw call around the conical cap.
static func _add_silo_roof_seams(root: Node3D, steel: Material) -> void:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	var unit := BoxMesh.new()
	for i in range(12):
		var angle := TAU*float(i)/12.0
		var radial := Vector3(cos(angle),0,sin(angle))
		var a := radial*0.08 + Vector3.UP*2.015
		var b := radial*0.67 + Vector3.UP*1.64
		var direction := b-a
		var basis := Basis(Quaternion(Vector3.RIGHT,direction.normalized()))
		tool.append_from(unit,0,Transform3D(basis.scaled_local(Vector3(direction.length(),0.018,0.022)),(a+b)*0.5))
	var seams := MeshInstance3D.new()
	seams.mesh = tool.commit()
	seams.material_override = steel
	root.add_child(seams)
	Models.cylinder(root,0.09,0.08,Vector3(0,2.04,0),steel)

## Upgrade fittings are batched by material, just like the base structure.
static func _add_upgrade_details(root: Node3D, kind: String, level: int, steel: Material, accent: Material) -> void:
	if level < 2:
		return
	var metal := SurfaceTool.new()
	var paint := SurfaceTool.new()
	metal.begin(Mesh.PRIMITIVE_TRIANGLES)
	paint.begin(Mesh.PRIMITIVE_TRIANGLES)
	var unit := BoxMesh.new()
	match kind:
		"nursery":
			_fitting(metal,unit,Vector3(0.08,0.30,1.30),Vector3(-0.69,0.92,0))
			_fitting(paint,unit,Vector3(0.30,0.12,0.24),Vector3(0,1.66,-0.35))
			if level >= 3:
				_fitting(paint,unit,Vector3(0.24,0.20,0.22),Vector3(0.66,0.36,0.63))
				_fitting(metal,unit,Vector3(0.09,0.10,0.60),Vector3(0.66,0.48,0.34))
		"irrigation":
			# Pump guard and service panel.
			for x in [-0.70,-0.04]:
				_fitting(metal,unit,Vector3(0.045,0.34,0.045),Vector3(x,0.36,0.62))
			_fitting(metal,unit,Vector3(0.70,0.045,0.045),Vector3(-0.37,0.53,0.62))
			_fitting(paint,unit,Vector3(0.21,0.12,0.07),Vector3(-0.37,0.38,0.56))
			# A raised pressure header makes the automated station legible.
			for z in [-0.48,0.12]:
				_fitting(metal,unit,Vector3(0.06,0.55,0.06),Vector3(0.35,1.51,z))
			_fitting(paint,unit,Vector3(0.54,0.19,0.72),Vector3(0.35,1.82,-0.18))
			if level >= 3:
				_fitting(paint,unit,Vector3(0.27,0.21,0.09),Vector3(0.54,0.67,0.49))
				_fitting(metal,unit,Vector3(0.12,0.12,1.18),Vector3(-0.34,0.87,0))
				_fitting(metal,unit,Vector3(0.12,0.65,0.12),Vector3(-0.34,0.59,-0.50))
				_fitting(paint,unit,Vector3(0.30,0.12,0.28),Vector3(-0.34,0.96,0.43))
		"harvest":
			# Loading rails at the entrance.
			for x in [-0.52,0.52]:
				_fitting(metal,unit,Vector3(0.05,0.38,0.05),Vector3(x,0.35,0.78))
				_fitting(metal,unit,Vector3(0.05,0.05,0.43),Vector3(x,0.53,0.60))
			_fitting(paint,unit,Vector3(0.30,0.06,0.18),Vector3(0,0.23,0.62))
			# Ridge monitor above the shed roof.
			_fitting(paint,unit,Vector3(0.34,0.20,1.16),Vector3(0,1.51,0))
			_fitting(metal,unit,Vector3(0.48,0.06,1.26),Vector3(0,1.64,0))
			if level >= 3:
				for x in [-0.32,0,0.32]:
					_fitting(paint,unit,Vector3(0.23,0.07,0.31),Vector3(x,0.25,0.57))
				# Side grain elevator and its angled discharge spout.
				_fitting(paint,unit,Vector3(0.20,1.58,0.24),Vector3(-0.88,0.91,-0.38))
				_fitting(metal,unit,Vector3(0.44,0.12,0.17),Vector3(-0.72,1.72,-0.38),0.35)
		"silo":
			_fitting(metal,unit,Vector3(0.15,0.15,0.32),Vector3(0.49,0.32,0.48))
			_fitting(paint,unit,Vector3(0.23,0.07,0.22),Vector3(0.49,0.42,0.52))
			_fitting(metal,unit,Vector3(0.13,1.54,0.13),Vector3(-0.74,0.91,0))
			_fitting(paint,unit,Vector3(0.23,0.18,0.23),Vector3(-0.74,1.70,0))
			if level >= 3:
				_fitting(metal,unit,Vector3(0.12,0.46,0.12),Vector3(-0.56,1.68,0))
				_fitting(paint,unit,Vector3(0.21,0.07,0.21),Vector3(-0.56,1.92,0))
				_fitting(metal,unit,Vector3(0.12,0.12,0.62),Vector3(-0.40,1.95,0))
				_fitting(paint,unit,Vector3(0.24,0.12,0.24),Vector3(0,2.12,0))
		"workshop":
			_fitting(metal,unit,Vector3(0.18,0.30,0.18),Vector3(-0.55,1.66,-0.38))
			_fitting(paint,unit,Vector3(0.28,0.07,0.28),Vector3(-0.55,1.84,-0.38))
			# A raised roof monitor identifies the powered processing tier.
			_fitting(paint,unit,Vector3(0.58,0.20,0.78),Vector3(0.30,1.72,-0.20),-0.40)
			_fitting(metal,unit,Vector3(0.68,0.06,0.88),Vector3(0.30,1.85,-0.20),-0.40)
			if level >= 3:
				_fitting(metal,unit,Vector3(0.40,0.07,0.30),Vector3(-0.36,0.21,0.52))
				_fitting(paint,unit,Vector3(0.31,0.20,0.25),Vector3(-0.36,0.34,0.52))
				for z in [0.23,0.55]:
					_fitting(paint,unit,Vector3(0.75,0.07,0.27),Vector3(-0.30,1.72,z),0.40)
	for batch in [[metal,steel],[paint,accent]]:
		var tool: SurfaceTool = batch[0]
		var mesh := tool.commit()
		if mesh == null or mesh.get_surface_count() == 0:
			continue
		var instance := MeshInstance3D.new()
		instance.mesh = mesh
		instance.material_override = batch[1]
		root.add_child(instance)

## Batch fittings by material so small details do not add a draw call each.
static func _fitting(tool: SurfaceTool, unit: BoxMesh, size: Vector3, at: Vector3, angle: float = 0.0) -> void:
	var basis := Basis(Vector3.BACK,angle).scaled_local(size)
	tool.append_from(unit,0,Transform3D(basis,at))

static func _add_details(root: Node3D, kind: String, trim: Material, steel: Material, roof: Material) -> void:
	var profile := Models.mineral_values()
	var gutter_width := clampf(float(profile.get("gutter_width_mm",85))/1000.0,0.05,0.12)
	var pipe_width := clampf(float(profile.get("downpipe_width_mm",45))/1000.0,0.025,0.07)
	var shoe_width := clampf(float(profile.get("post_shoe_width_mm",170))/1000.0,0.12,0.22)
	var unit := BoxMesh.new()
	var framing := SurfaceTool.new()
	var metal := SurfaceTool.new()
	var seams := SurfaceTool.new()
	var glazing := SurfaceTool.new()
	for tool in [framing,metal,seams,glazing]:
		tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	match kind:
		"harvest":
			# Raised siding rails and diagonal braces frame the open entrance.
			for side in [-1,1]:
				# Rain channels run beneath both eaves and drain at the back.
				_fitting(metal,unit,Vector3(gutter_width,pipe_width,1.68),Vector3(side*0.85,1.06,0))
				_fitting(metal,unit,Vector3(0.018,0.065,1.68),Vector3(side*0.89,1.08,0))
				_fitting(metal,unit,Vector3(pipe_width,0.86,pipe_width),Vector3(side*0.85,0.61,-0.75))
				_fitting(metal,unit,Vector3(0.045,0.045,0.17),Vector3(side*0.85,0.20,-0.81))
				for y in [0.28,0.98]:
					_fitting(framing,unit,Vector3(0.07,0.07,1.38),Vector3(side*0.80,y,0))
				_fitting(framing,unit,Vector3(0.08,0.76,0.07),Vector3(side*0.73,0.64,0.70))
				for z in [-0.66,0.66]:
					_fitting(metal,unit,Vector3(0.13,0.09,0.035),Vector3(side*0.73,0.24,z+0.065))
				for z in range(7):
					_fitting(seams,unit,Vector3(0.94,0.025,0.026),Vector3(side*0.39,1.31,-0.72+z*0.24),-side*0.35)
			_fitting(framing,unit,Vector3(1.48,0.09,0.09),Vector3(0,1.12,0.68))
		"silo":
			# Ladder rails and rungs sit clear of the curved tank wall.
			for x in [-0.16,0.16]:
				_fitting(metal,unit,Vector3(0.035,1.50,0.035),Vector3(x,0.91,0.72))
			for i in range(8):
				_fitting(metal,unit,Vector3(0.34,0.026,0.035),Vector3(0,0.27+i*0.18,0.72))
			for y in [0.42,1.38]:
				_fitting(metal,unit,Vector3(0.40,0.045,0.14),Vector3(0,y,0.67))
		"irrigation":
			# Tank legs, mounting shoes, level gauge and outlet pipe.
			for x in [0.11,0.59]:
				for z in [-0.44,0.04]:
					_fitting(metal,unit,Vector3(0.07,0.47,0.07),Vector3(x,0.34,z))
					_fitting(metal,unit,Vector3(0.15,0.045,0.15),Vector3(x,0.13,z))
			_fitting(metal,unit,Vector3(0.15,0.66,0.055),Vector3(0.35,1.02,0.16))
			for y in [0.77,0.94,1.11,1.28]:
				_fitting(seams,unit,Vector3(0.075,0.025,0.018),Vector3(0.35,y,0.194))
			_fitting(metal,unit,Vector3(0.08,0.39,0.08),Vector3(0.69,0.42,-0.20))
			_fitting(metal,unit,Vector3(0.31,0.08,0.08),Vector3(0.55,0.25,-0.20))
			for i in range(4):
				_fitting(metal,unit,Vector3(0.045,0.19,0.035),Vector3(-0.62+i*0.13,0.32,0.535))
			_fitting(metal,unit,Vector3(0.12,0.12,0.27),Vector3(0.35,0.26,0.22))
			_fitting(framing,unit,Vector3(0.19,0.04,0.11),Vector3(-0.38,0.61,0.21))
		"workshop":
			# Both eaves drain toward the rear; folded seams follow each pitch.
			# Rear cladding and battens leave the loading side open. The roof
			# lights use opaque glass to stay inexpensive on mobile renderers.
			for board in range(5):
				_fitting(framing,unit,Vector3(1.48,0.135,0.055),Vector3(0,0.23+board*0.15,-0.66))
			for x in [-0.70,0,0.70]:
				_fitting(framing,unit,Vector3(0.065,0.89,0.075),Vector3(x,0.55,-0.61))
			for x in [-0.36,0.36]:
				_fitting(framing,unit,Vector3(0.82,0.055,0.065),Vector3(x,0.57,-0.57),0.72 if x < 0 else -0.72)
			_fitting(metal,unit,Vector3(1.40,0.045,0.16),Vector3(0,0.15,0.75))
			for side in [-1,1]:
				_fitting(metal,unit,Vector3(0.49,0.035,0.70),Vector3(side*0.48,1.63,-0.28),-side*0.40)
				_fitting(glazing,unit,Vector3(0.41,0.025,0.61),Vector3(side*0.48,1.66,-0.28),-side*0.40)
			for side in [-1,1]:
				_fitting(metal,unit,Vector3(gutter_width,pipe_width,1.84),Vector3(side*0.98,1.29,0))
				_fitting(metal,unit,Vector3(0.018,0.07,1.84),Vector3(side*1.02,1.31,0))
				for i in range(8):
					_fitting(seams,unit,Vector3(1.12,0.025,0.026),Vector3(side*0.48,1.595,-0.84+i*0.24),-side*0.40)
			_fitting(seams,unit,Vector3(0.17,0.055,1.90),Vector3(0,1.79,0))
			_fitting(metal,unit,Vector3(pipe_width,1.06,pipe_width),Vector3(-0.91,0.72,-0.68))
			_fitting(metal,unit,Vector3(0.18,0.045,0.045),Vector3(-0.98,0.20,-0.68))
			for x in [-0.78,0.78]:
				for z in [-0.66,0.66]:
					_fitting(metal,unit,Vector3(shoe_width,0.035,shoe_width),Vector3(x,0.12,z))
					_fitting(metal,unit,Vector3(0.105,0.13,0.105),Vector3(x,0.18,z))
			for z in [-0.66,0.66]:
				_fitting(framing,unit,Vector3(1.65,0.08,0.08),Vector3(0,1.30,z))
				for side in [-1,1]:
					_fitting(framing,unit,Vector3(0.88,0.065,0.07),Vector3(side*0.38,1.55,z),-side*0.40)
				_fitting(framing,unit,Vector3(0.34,0.065,0.07),Vector3(-0.62,1.16,z),0.75)
				_fitting(framing,unit,Vector3(0.34,0.065,0.07),Vector3(0.62,1.16,z),-0.75)
			for z in [-0.30,0.30]:
				_fitting(metal,unit,Vector3(0.69,0.025,0.035),Vector3(0.42,0.57,z))
	var batches := [[metal,steel]]
	if kind in ["harvest","irrigation","workshop"]:
		batches.append([framing,trim])
	if kind in ["harvest","workshop","irrigation"]:
		var seam_material: Material = Models.material(Color("#80c4d2"),0.35,0.15) if kind == "irrigation" else roof
		batches.append([seams,seam_material])
	if kind == "workshop":
		batches.append([glazing,Models.material(Color("#638e98"),0.28,0.38)])
	for batch in batches:
		var tool: SurfaceTool = batch[0]
		var mesh := tool.commit()
		if mesh == null or mesh.get_surface_count() == 0:
			continue
		var instance := MeshInstance3D.new()
		instance.mesh = mesh
		instance.material_override = batch[1]
		root.add_child(instance)
