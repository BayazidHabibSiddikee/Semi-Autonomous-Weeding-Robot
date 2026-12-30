extends RefCounted
## Small synthetic observations for the test track. These are game sensor models,
## not calibrated camera or lidar drivers. Coordinates use +X as rover forward.

const CAMERA_RANGE := 1.35
const LIDAR_RANGE := 2.0
const WIDTH := 32
const HEIGHT := 24

## Illustrative visibility factors for the game weather cycle.
static func visibility(weather: int, lidar: bool) -> float:
	if weather == 1:
		return 0.92 if lidar else 0.65
	if weather == 2:
		return 0.97 if lidar else 0.90
	return 1.0

static func effective_range(weather: int, lidar: bool) -> float:
	return (LIDAR_RANGE if lidar else CAMERA_RANGE)*visibility(weather,lidar)

## The preview and detector share the same tiny synthetic camera frame.
static func camera_frame(target: Vector2, clarity: float = 1.0) -> Dictionary:
	var frame := Image.create(WIDTH,HEIGHT,false,Image.FORMAT_RGB8)
	frame.fill(Color(0.20,0.40,0.22))
	var distance := target.length()
	var forward := Vector2(1.0,0.65).normalized()
	var right := Vector2(-forward.y,forward.x)
	var depth := target.dot(forward)
	var side := target.dot(right)
	if distance > CAMERA_RANGE*clampf(clarity,0.0,1.0) or depth <= 0:
		return {"image":frame,"error":"Camera: target outside visible range."}
	var focal := float(WIDTH)/(2.0*tan(deg_to_rad(45.0)))
	var center := Vector2(float(WIDTH)*0.5+side/depth*focal,float(HEIGHT)*0.5)
	if center.x < 0 or center.x >= WIDTH or center.y < 0 or center.y >= HEIGHT:
		return {"image":frame,"error":"Camera: target outside view."}
	var half := clampi(int(3.0/maxf(distance,0.2)),1,7)
	var box := Rect2i(Vector2i(int(center.x)-half,int(center.y)-half),Vector2i(half*2+1,half*2+1))
	frame.fill_rect(box.intersection(Rect2i(0,0,WIDTH,HEIGHT)),Color(0.92,0.37,0.08))
	return {"image":frame,"error":""}

static func marker_pixel(pixel: Color) -> bool:
	return pixel.r > 0.6 and pixel.r > pixel.g*1.5 and pixel.r > pixel.b*1.5

static func camera_mask(frame: Image) -> Image:
	var mask := Image.create(WIDTH,HEIGHT,false,Image.FORMAT_RGB8)
	for y in range(HEIGHT):
		for x in range(WIDTH):
			if marker_pixel(frame.get_pixel(x,y)):
				mask.set_pixel(x,y,Color(0.95,0.72,0.22))
	return mask

static func camera_observation(target: Vector2, clarity: float = 1.0) -> Dictionary:
	var capture := camera_frame(target,clarity)
	if not str(capture.error).is_empty():
		return {"found":false,"label":str(capture.error)}
	var frame: Image = capture.image
	var count := 0
	var total := Vector2.ZERO
	for y in range(HEIGHT):
		for x in range(WIDTH):
			if marker_pixel(frame.get_pixel(x,y)):
				count += 1
				total += Vector2(x,y)
	if count == 0:
		return {"found":false,"label":"Camera: no marker pixels."}
	var centroid := Vector2i((total/float(count)).round())
	return {"found":true,"label":"Camera: marker at pixel %d, %d." % [centroid.x,centroid.y]}

## Distances are INF for rays without a return. Used by both the view and scan.
static func lidar_returns(target: Vector2, clarity: float = 1.0) -> PackedFloat32Array:
	const RAYS := 96
	const RADIUS := 0.15
	var returns := PackedFloat32Array()
	returns.resize(RAYS)
	returns.fill(INF)
	for i in range(RAYS):
		var angle := TAU*float(i)/float(RAYS)
		var direction := Vector2(cos(angle),sin(angle))
		var projection := target.dot(direction)
		if projection <= 0:
			continue
		var perpendicular_sq := target.length_squared()-projection*projection
		var discriminant := RADIUS*RADIUS-perpendicular_sq
		if discriminant < 0:
			continue
		var hit := maxf(0.0,projection-sqrt(discriminant))
		if hit <= LIDAR_RANGE*clampf(clarity,0.0,1.0):
			returns[i] = hit
	return returns

static func lidar_observation(target: Vector2, clarity: float = 1.0) -> Dictionary:
	var nearest := INF
	for hit in lidar_returns(target,clarity):
		nearest = minf(nearest,float(hit))
	if is_inf(nearest):
		return {"found":false,"label":"Lidar: no return in range."}
	return {"found":true,"label":"Lidar: target return at %.2f m." % nearest}
