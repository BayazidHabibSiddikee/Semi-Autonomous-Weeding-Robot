extends Control
## Lightweight top-down view of the same synthetic sensor model used on the track.

const Sensors := preload("res://farm_sensors.gd")
var lidar := false
var weather := 0
var distance := 1.0
# 0 = range map, 1 = raw feed, 2 = camera threshold mask.
var feed_mode := 0
var feed_texture: Texture2D
var returns := PackedFloat32Array()

## Refresh only when the player changes the preview settings.
func update_feed() -> void:
	var target := Vector2(1.0,0.65).normalized()*distance
	var clarity := Sensors.visibility(weather,lidar)
	feed_texture = null
	returns = PackedFloat32Array()
	if feed_mode > 0:
		if lidar:
			returns = Sensors.lidar_returns(target,clarity)
		else:
			var capture: Dictionary = Sensors.camera_frame(target,clarity)
			var frame: Image = capture.image
			if feed_mode == 2:
				frame = Sensors.camera_mask(frame)
			feed_texture = ImageTexture.create_from_image(frame)
	queue_redraw()


func _draw() -> void:
	if feed_mode > 0:
		_draw_feed()
		return
	var center := Vector2(size.x*(0.5 if lidar else 0.30),size.y*0.52)
	var scale_px := minf(size.x*0.17,size.y*0.18)
	var angle := atan2(0.65,1.0)
	var reach := Sensors.effective_range(weather,lidar)*scale_px
	var start := 0.0 if lidar else angle-PI/4
	var end := TAU if lidar else angle+PI/4
	draw_rect(Rect2(Vector2.ZERO,size),Color("#263b32"))
	for n in range(1,4):
		draw_arc(center,float(n)*scale_px,0,TAU,64,Color("#42564a"),1.0,true)
	if lidar:
		draw_circle(center,reach,Color(0.37,0.75,0.74,0.20))
	else:
		var cone := PackedVector2Array([center])
		for n in range(33):
			var a := lerpf(start,end,float(n)/32.0)
			cone.append(center+Vector2.from_angle(a)*reach)
		draw_colored_polygon(cone,Color(0.93,0.75,0.31,0.22))
	draw_arc(center,reach,start,end,48,Color("#a8d4af") if lidar else Color("#edc45e"),2.0,true)
	var target := center+Vector2.from_angle(angle)*distance*scale_px
	draw_line(center,target,Color("#dce7c7"),1.0,true)
	draw_circle(center,8,Color("#e5e9d6"))
	draw_circle(target,7,Color("#f3a85b"))
	draw_string(ThemeDB.fallback_font,Vector2(12,size.y-12),"Top view · rings = 1 m",HORIZONTAL_ALIGNMENT_LEFT,-1,14,Color("#dce7c7"))

func _draw_feed() -> void:
	draw_rect(Rect2(Vector2.ZERO,size),Color("#263b32"))
	if not lidar and feed_texture != null:
		var available := Vector2(size.x-24,size.y-38)
		var scale_factor := minf(available.x/float(Sensors.WIDTH),available.y/float(Sensors.HEIGHT))
		var frame_size := Vector2(Sensors.WIDTH,Sensors.HEIGHT)*scale_factor
		var rect := Rect2(Vector2((size.x-frame_size.x)*0.5,8),frame_size)
		draw_texture_rect(feed_texture,rect,false)
		draw_string(ThemeDB.fallback_font,Vector2(12,size.y-10),
			"Camera · marker mask" if feed_mode == 2 else "Synthetic camera · 32 × 24",
			HORIZONTAL_ALIGNMENT_LEFT,-1,14,Color("#dce7c7"))
	elif lidar:
		var center := Vector2(size.x*0.5,(size.y-24)*0.5)
		var radius := minf(size.x*0.42,(size.y-30)*0.48)
		var reach := Sensors.effective_range(weather,true)
		var scale_px := radius/Sensors.LIDAR_RANGE
		draw_arc(center,reach*scale_px,0,TAU,64,Color("#789b80"),1.5,true)
		for i in range(returns.size()):
			var direction := Vector2.from_angle(TAU*float(i)/float(returns.size()))
			var hit := float(returns[i])
			if is_inf(hit):
				draw_line(center,center+direction*reach*scale_px,Color(0.45,0.72,0.62,0.09),1.0)
			else:
				var point := center+direction*hit*scale_px
				draw_line(center,point,Color("#83c9b6"),1.5,true)
				draw_circle(point,3.0,Color("#edc45e"))
		draw_circle(center,5,Color("#e5e9d6"))
		draw_string(ThemeDB.fallback_font,Vector2(12,size.y-10),"Lidar · returned rays",
			HORIZONTAL_ALIGNMENT_LEFT,-1,14,Color("#dce7c7"))
