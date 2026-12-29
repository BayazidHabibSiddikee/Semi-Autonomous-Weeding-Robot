extends Control
## Lightweight top-down view of the same synthetic sensor model used on the track.

const Sensors := preload("res://farm_sensors.gd")
var lidar := false
var weather := 0
var distance := 1.0

func _draw() -> void:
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
