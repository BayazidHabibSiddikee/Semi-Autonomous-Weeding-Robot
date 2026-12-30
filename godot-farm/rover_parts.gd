extends RefCounted
## Shared meshes for the workshop, parked machines and moving wheels.
## Parts retain their assembly origin; the wheel axle runs along local Y.

const Models := preload("res://farm_models.gd")
static var meshes: Dictionary = {}
static var finishes: Dictionary = {}
static var paints: Dictionary = {}
const PAINT_COLORS := {"slate":"#527278","leaf":"#69934c","ochre":"#c18b32","clay":"#a85e40"}

## Shared 128 px maps keep the same finish on previews and working rovers.
static func _equipment_surface(mat: StandardMaterial3D, surface: String, relief: float) -> StandardMaterial3D:
	var prefix := "res://assets/equipment-" + surface
	mat.normal_enabled = true
	mat.normal_texture = load(prefix + "-normal.png") as Texture2D
	mat.normal_scale = relief
	mat.roughness_texture = load(prefix + "-roughness.png") as Texture2D
	mat.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_RED
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	return mat

static func _init_finishes() -> void:
	if not finishes.is_empty():
		return
	var response: Dictionary = {}
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://equipment_finishes.json"))
	if parsed is Dictionary:
		response = parsed
	var paint_rough := float(response.get("paint_roughness",48))/100.0
	var paint_metal := float(response.get("paint_metal",52))/100.0
	var steel_rough := float(response.get("steel_roughness",42))/100.0
	var steel_metal := float(response.get("steel_metal",75))/100.0
	finishes = {
		# Use the same grain as the farm buildings, including on wooden frames.
		"wood":Models.surface(Models.material(Color.WHITE,0.88),"timber-albedo.png","wood-normal.png",0.55),
		"steel":_equipment_surface(Models.material(Color("#82949a"),steel_rough,steel_metal),"metal",0.32),
		"dark":Models.material(Color("#38464a"),0.63,0.48),
		"rubber":_equipment_surface(Models.material(Color("#282c29"),float(response.get("rubber_roughness",97))/100.0),"rubber",0.7),
		"tread":_equipment_surface(Models.material(Color("#343b34"),float(response.get("tread_roughness",94))/100.0),"rubber",0.7),
		"brass":_equipment_surface(Models.material(Color("#d2a451"),0.46,0.65),"metal",0.22),
		"glass":Models.material(Color("#214e60"),0.19,0.45),
		"blue":Models.material(Color("#348b9a"),0.49,0.48),
		"amber":Models.material(Color("#d29a38"),0.51,0.45),
		"green":Models.material(Color("#69934c"),0.60,0.35),
		"enamel":_equipment_surface(Models.material(Color("#527278"),paint_rough,paint_metal),"metal",0.25),
		"paint":_equipment_surface(Models.material(Color(PAINT_COLORS.slate),paint_rough,paint_metal),"metal",0.25)
	}
	for key in PAINT_COLORS:
		paints[key] = finishes.paint if key == "slate" else _equipment_surface(Models.material(Color(PAINT_COLORS[key]),paint_rough,paint_metal),"metal",0.25)

static func _append(layers: Dictionary, finish: String, shape: Mesh, at: Vector3, rotation: Vector3) -> void:
	if not layers.has(finish):
		var surface := SurfaceTool.new()
		surface.begin(Mesh.PRIMITIVE_TRIANGLES)
		layers[finish] = surface
	var tool: SurfaceTool = layers[finish]
	tool.append_from(shape,0,Transform3D(Basis.from_euler(rotation),at))

static func _box(layers: Dictionary, finish: String, size: Vector3, at: Vector3, rotation: Vector3 = Vector3.ZERO) -> void:
	var shape := BoxMesh.new()
	shape.size = size
	_append(layers,finish,shape,at,rotation)

static func _cylinder(layers: Dictionary, finish: String, radius: float, height: float, at: Vector3, rotation: Vector3 = Vector3.ZERO, top: float = -1.0, segments: int = 12) -> void:
	var shape := CylinderMesh.new()
	shape.top_radius = radius if top < 0 else top
	shape.bottom_radius = radius
	shape.height = height
	shape.radial_segments = segments
	shape.rings = 1
	_append(layers,finish,shape,at,rotation)

static func _frame(layers: Dictionary, steel: bool) -> void:
	_box(layers,"enamel" if steel else "wood",Vector3(0.258,0.12,0.258),Vector3(0,-0.025,0))
	# Side rails and a recessed service plate make the frame readable from above.
	for side in [-1,1]:
		_box(layers,"paint",Vector3(0.265,0.035,0.027),Vector3(0,0.044,side*0.112))
		_box(layers,"dark",Vector3(0.023,0.035,0.205),Vector3(side*0.119,-0.061,0))
		for end in [-1,1]:
			_cylinder(layers,"brass",0.012,0.012,Vector3(end*0.102,0.065,side*0.112),Vector3.ZERO,-1,6)
	_box(layers,"dark",Vector3(0.172,0.018,0.153),Vector3(0,0.043,0))
	for n in range(3):
		_box(layers,"steel" if steel else "wood",Vector3(0.012,0.008,0.115),Vector3(-0.044+n*0.044,0.056,0))

static func _wheel(layers: Dictionary, choice: int) -> void:
	var width := [0.10,0.19,0.11][choice] as float
	_cylinder(layers,"rubber",0.124,width,Vector3.ZERO,Vector3.ZERO,-1,20)
	if choice == 2:
		# Smooth shoulder rings distinguish the low rolling resistance tire.
		for side in [-1,1]:
			_cylinder(layers,"tread",0.127,0.014,Vector3(0,side*width*0.32,0),Vector3.ZERO,-1,20)
	else:
		for n in range(14):
			var angle := TAU*float(n)/14.0
			var at := Vector3(cos(angle)*0.127,0,sin(angle)*0.127)
			_box(layers,"tread",Vector3(0.031,width*0.93,0.041),at,Vector3(0,-angle,0))
	_cylinder(layers,"steel",0.073,width+0.014,Vector3.ZERO)
	_cylinder(layers,"dark",0.031,width+0.026,Vector3.ZERO)
	for side in [-1,1]:
		for n in range(6):
			var angle := TAU*float(n)/6.0
			_cylinder(layers,"brass",0.009,0.012,Vector3(cos(angle)*0.05,side*(width*0.5+0.012),sin(angle)*0.05),Vector3.ZERO,-1,6)

## A stationary axle bridges the gap between each wheel and its frame.
static func _axle(layers: Dictionary) -> void:
	_cylinder(layers,"steel",0.027,0.28,Vector3.ZERO,Vector3(PI/2,0,0))
	for side in [-1,1]:
		_cylinder(layers,"dark",0.041,0.034,Vector3(0,0,side*0.105),Vector3(PI/2,0,0))
		_cylinder(layers,"brass",0.031,0.012,Vector3(0,0,side*0.13),Vector3(PI/2,0,0),-1,6)

static func _sensor(layers: Dictionary, lidar: bool) -> void:
	_box(layers,"dark",Vector3(0.14,0.025,0.15),Vector3(0,0.095,0))
	if lidar:
		_cylinder(layers,"steel",0.034,0.13,Vector3(0,0.16,0))
		_cylinder(layers,"glass",0.078,0.07,Vector3(0,0.25,0))
		_cylinder(layers,"steel",0.083,0.018,Vector3(0,0.29,0))
		_cylinder(layers,"brass",0.079,0.009,Vector3(0,0.218,0))
	else:
		_box(layers,"enamel",Vector3(0.145,0.112,0.16),Vector3(0,0.163,0))
		_box(layers,"dark",Vector3(0.16,0.018,0.174),Vector3(0,0.223,0))
		_cylinder(layers,"steel",0.045,0.036,Vector3(0.085,0.164,0),Vector3(0,0,PI/2))
		_cylinder(layers,"glass",0.034,0.012,Vector3(0.106,0.164,0),Vector3(0,0,PI/2))
		_cylinder(layers,"brass",0.009,0.01,Vector3(0.075,0.195,0.057),Vector3(0,0,PI/2),-1,6)

static func _tool(layers: Dictionary, choice: int) -> void:
	var finish := ["blue","amber","green"][choice] as String
	_box(layers,"dark",Vector3(0.16,0.055,0.12),Vector3(-0.12,0.078,0))
	if choice == 0:
		_cylinder(layers,finish,0.049,0.12,Vector3(-0.14,0.12,0),Vector3(PI/2,0,0))
		_cylinder(layers,"steel",0.028,0.15,Vector3(-0.23,0.105,0),Vector3(0,0,PI/2))
		_cylinder(layers,"brass",0.041,0.045,Vector3(-0.30,0.105,0),Vector3(0,0,PI/2),0.025)
	elif choice == 1:
		_cylinder(layers,finish,0.049,0.13,Vector3(-0.15,0.12,0),Vector3(0,0,PI/2))
		for side in [-1,1]:
			_box(layers,"steel",Vector3(0.14,0.037,0.032),Vector3(-0.24,0.105,side*0.063),Vector3(0,side*0.18,0))
			_box(layers,"brass",Vector3(0.04,0.038,0.036),Vector3(-0.30,0.105,side*0.05))
	else:
		_cylinder(layers,finish,0.072,0.14,Vector3(-0.13,0.18,0),Vector3.ZERO,0.096)
		_cylinder(layers,"dark",0.084,0.014,Vector3(-0.13,0.252,0))
		_cylinder(layers,"steel",0.025,0.12,Vector3(-0.21,0.08,0),Vector3(0,0,PI/2))

static func part_mesh(category: String, choice: int) -> ArrayMesh:
	var key := "%s:%d" % [category,choice]
	if meshes.has(key):
		return meshes[key]
	_init_finishes()
	var layers: Dictionary = {}
	match category:
		"frame": _frame(layers,choice == 1)
		"drive": _wheel(layers,choice)
		"axle": _axle(layers)
		"sensor": _sensor(layers,choice == 1)
		"tool": _tool(layers,choice)
	var mesh := ArrayMesh.new()
	for finish in layers:
		var surface: SurfaceTool = layers[finish]
		surface.commit(mesh)
		mesh.surface_set_material(mesh.get_surface_count()-1,finishes[finish])
	meshes[key] = mesh
	return mesh

static func instance(parent: Node3D, category: String, choice: int, at: Vector3, paint: String = "slate") -> MeshInstance3D:
	var visual := MeshInstance3D.new()
	visual.mesh = part_mesh(category,choice)
	if category == "frame" and paints.has(paint):
		for surface in range(visual.mesh.get_surface_count()):
			if visual.mesh.surface_get_material(surface) == finishes.paint:
				visual.set_surface_override_material(surface,paints[paint])
	visual.position = at
	parent.add_child(visual)
	return visual

## Assemble the same meshes for the farm, workshop and catalog renders.
static func assembly(parent: Node3D, parts: Array, paint: String) -> Array[MeshInstance3D]:
	var wheels: Array[MeshInstance3D] = []
	for part in parts:
		var at := Vector3((int(part.x)-2)*0.28,0,(int(part.z)-1)*0.28)
		if part.category == "drive":
			for frame in parts:
				if frame.category == "frame" and int(frame.x) == int(part.x) and abs(int(frame.z)-int(part.z)) == 1:
					var side := signi(int(frame.z)-int(part.z))
					instance(parent,"axle",0,at+Vector3(0,-0.11,side*0.14))
					break
			var wheel := instance(parent,"drive",int(part.choice),at+Vector3(0,-0.15,0))
			wheel.rotation.x = PI/2
			wheels.append(wheel)
		else:
			instance(parent,str(part.category),int(part.choice),at,paint)
	return wheels
