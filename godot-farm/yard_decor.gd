extends RefCounted
## Small decorations share one vertex-colored mesh for the whole yard.
const SPECS := {
	"planter":{"name":"Flower planter","cost":12,"half":Vector2(0.34,0.26)},
	"lamp":{"name":"Yard lamp","cost":18,"half":Vector2(0.18,0.18)},
	"fence":{"name":"Fence","cost":8,"half":Vector2(0.48,0.10)}
}
const LIMIT := 24

static func half_size(kind: String, rotation: int) -> Vector2:
	var half: Vector2 = SPECS[kind].half
	return Vector2(half.y,half.x) if posmod(rotation,2) == 1 else half

static func footprint(kind: String, point: Vector2, rotation: int, margin: float = 0.0) -> Rect2:
	var half := half_size(kind,rotation)+Vector2.ONE*margin
	return Rect2(point-half,half*2.0)

static func _triangle(tool: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, color: Color, pose: Transform3D) -> void:
	var normal := (b-a).cross(c-a).normalized()
	for p in [a,b,c]:
		tool.set_normal(pose.basis*normal)
		tool.set_color(color)
		tool.add_vertex(pose*Vector3(p))

static func _box(tool: SurfaceTool, center: Vector3, size: Vector3, color: Color, pose: Transform3D) -> void:
	var h := size*0.5
	var p := [center+Vector3(-h.x,-h.y,-h.z),center+Vector3(h.x,-h.y,-h.z),
		center+Vector3(h.x,h.y,-h.z),center+Vector3(-h.x,h.y,-h.z),
		center+Vector3(-h.x,-h.y,h.z),center+Vector3(h.x,-h.y,h.z),
		center+Vector3(h.x,h.y,h.z),center+Vector3(-h.x,h.y,h.z)]
	for face in [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]]:
		_triangle(tool,p[face[0]],p[face[1]],p[face[2]],color,pose)
		_triangle(tool,p[face[0]],p[face[2]],p[face[3]],color,pose)

static func _crown(tool: SurfaceTool, center: Vector3, radius: Vector3, color: Color, pose: Transform3D) -> void:
	for i in range(6):
		var a := TAU*float(i)/6.0
		var b := TAU*float(i+1)/6.0
		var left := center+Vector3(cos(a)*radius.x,0,sin(a)*radius.z)
		var right := center+Vector3(cos(b)*radius.x,0,sin(b)*radius.z)
		_triangle(tool,left,center+Vector3.UP*radius.y,right,color,pose)
		_triangle(tool,right,center-Vector3.UP*radius.y,left,color,pose)

static func mesh_for(items: Array) -> ArrayMesh:
	if items.is_empty():
		return null
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for item in items:
		var at: Vector2 = item.position
		var pose := Transform3D(Basis(Vector3.UP,float(item.rotation)*PI/2.0),Vector3(at.x,0,at.y))
		match str(item.kind):
			"planter":
				_box(tool,Vector3(0,0.12,0),Vector3(0.66,0.24,0.50),Color("#9d6041"),pose)
				_box(tool,Vector3(0,0.24,0),Vector3(0.61,0.025,0.45),Color("#57412b"),pose)
				for i in range(4):
					var pos := Vector3(-0.23+float(i)*0.15,0.34,0.06 if i%2 == 0 else -0.06)
					_crown(tool,pos,Vector3(0.12,0.14,0.12),Color("#54823c"),pose)
					_crown(tool,pos+Vector3.UP*0.12,Vector3.ONE*0.065,Color("#efbb52") if i%2 == 0 else Color("#d96565"),pose)
			"lamp":
				var iron := Color("#3d5050")
				_box(tool,Vector3(0,0.06,0),Vector3(0.30,0.12,0.30),iron,pose)
				_box(tool,Vector3(0,0.48,0),Vector3(0.075,0.84,0.075),iron,pose)
				_box(tool,Vector3(0,0.91,0),Vector3(0.24,0.22,0.24),Color("#f2cf7b"),pose)
				_box(tool,Vector3(0,1.04,0),Vector3(0.31,0.06,0.31),iron,pose)
			"fence":
				var wood := Color("#a77b45")
				for x in [-0.43,0.43]:
					_box(tool,Vector3(x,0.28,0),Vector3(0.11,0.56,0.14),wood,pose)
				for y in [0.20,0.43]:
					_box(tool,Vector3(0,y,0),Vector3(0.86,0.11,0.08),wood.lightened(0.12),pose)
	return tool.commit()

static func material() -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo = true
	mat.roughness = 0.88
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	return mat
