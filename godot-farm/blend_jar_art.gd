extends Control
## Lightweight product illustration shared by recipe cards and the studio.

var mix: Array = []
var lid_color := Color("#a88a55")
var label_color := Color("#f4e6b8")
var dried := false
var art_scale := 1.0

func _rect(at: Vector2, extent: Vector2, color: Color) -> void:
	draw_rect(Rect2(at*art_scale,extent*art_scale),color)

func _round(at: Vector2, extent: Vector2, radius: float, color: Color) -> void:
	_rect(at+Vector2(radius,0),Vector2(extent.x-2*radius,extent.y),color)
	_rect(at+Vector2(0,radius),Vector2(extent.x,extent.y-2*radius),color)
	for x in [radius,extent.x-radius]:
		for y in [radius,extent.y-radius]:
			draw_circle((at+Vector2(x,y))*art_scale,radius*art_scale,color)

func _draw() -> void:
	# Glass silhouette and the dark base keep the jar readable on pale cards.
	_round(Vector2(11,15),Vector2(44,64),8,Color("#627d70"))
	_round(Vector2(13,16),Vector2(40,60),7,Color("#c4d4be"))
	var total := 0
	for amount in mix:
		total += int(amount)
	var colors := [Color("#cc4931"),Color("#779c3c"),Color("#dbab3b")]
	var bottom := 71.0
	for crop in range(mini(mix.size(),colors.size())):
		if int(mix[crop]) <= 0 or total <= 0:
			continue
		var height := 44.0*float(mix[crop])/float(total)
		bottom -= height
		var pigment: Color = colors[crop].darkened(0.22) if dried else colors[crop]
		for band in range(16):
			var t := float(band)/15.0
			var shade := pigment.darkened(0.34).lerp(pigment.lightened(0.23),sin(t*PI)*0.88)
			_rect(Vector2(16+band*2.1,bottom),Vector2(2.2,height+0.3),shade)
		# Small, deterministic flecks suggest the texture of the harvest.
		for fleck in range(8):
			var x := 19.0+fposmod(float(fleck*13+crop*7),27.0)
			var y := bottom+1.0+fposmod(float(fleck*7+crop*3),maxf(1.0,height-2.0))
			draw_circle(Vector2(x,y)*art_scale,0.75*art_scale,pigment.lightened(0.25) if fleck%2 == 0 else pigment.darkened(0.25))
	_round(Vector2(14,6),Vector2(38,12),3,lid_color.darkened(0.24))
	_round(Vector2(14,5),Vector2(38,10),3,lid_color)
	for rib in range(9):
		_rect(Vector2(18+rib*3.5,8),Vector2(0.8,5),lid_color.darkened(0.24))
	_rect(Vector2(18,6),Vector2(29,1),lid_color.lightened(0.28))
	_rect(Vector2(15,20),Vector2(1.4,48),Color(1,1,0.90,0.58))
	_rect(Vector2(50,22),Vector2(1,44),Color(1,1,0.90,0.35))
	_round(Vector2(14,39),Vector2(38,18),3,label_color.darkened(0.22))
	_round(Vector2(15,39),Vector2(36,16),3,label_color)
	_rect(Vector2(19,41),Vector2(28,0.6),label_color.darkened(0.18))
	_rect(Vector2(19,53),Vector2(28,0.6),label_color.darkened(0.18))
	_rect(Vector2(19,74),Vector2(28,1),Color(1,1,0.9,0.38))
