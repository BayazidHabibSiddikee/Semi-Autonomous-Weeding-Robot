#!/usr/bin/env python3
"""Render the AgriFarma trailer from project screenshots using Pillow, ffmpeg and espeak-ng."""
from pathlib import Path
import math
import subprocess
import tempfile
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parent
W,H = 1280,720
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def font(size, bold=False):
    return ImageFont.truetype(BOLD if bold else FONT,size)
def run(*args):
    subprocess.run([str(a) for a in args],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
chapters = [
 ('farm','01','A farm you\ncan grow','Start small. Build skills. Expand.', 'Start with a small farm. Plant, harvest and sell crops, then use what you earn to grow into the next stage.'),
 ('farm','02','Progress one\nlevel at a time','Explore the farm economy.', 'Each career stage introduces new work and equipment. Make decisions about your farm budget, and learn why timing matters.'),
 ('studio','03','Design your\nown rover','Explore Robot Studio.', 'In Robot Studio, assemble a rover from components. Explore how parts fit together and how a design can move.'),
 ('engineering','04','Explore the\nengineering','Inspect parts and systems.', 'Open the engineering lab to examine a robot and explore its physical and electrical systems through interactive tools.'),
 ('model','05','Investigate\nmodel behavior','Explore simulation assumptions.', 'Model Lab lets you investigate engineering estimates. Change inputs and see how the predicted behavior responds.'),
 ('learn','06','Learn as\nyou build','Connect practice with lessons.', 'Learning paths bring the ideas together. Explore lessons on robotics, control and machine learning as you work through the game.'),
 ('farm','07','Meet AgriFarma','Explore the project on GitHub.', 'AgriFarma brings farming, robotics and learning into one browser experience. Explore the project on GitHub and help shape what comes next.'),
]
def stamp(seconds, ms=0):
    return f"{seconds//3600:02d}:{seconds//60%60:02d}:{seconds%60:02d},{ms:03d}"
def wrap(draw, text, f, width):
    lines=[]
    for para in text.split('\n'):
        line=''
        for word in para.split():
            candidate=(line+' '+word).strip()
            if line and draw.textlength(candidate,font=f)>width:
                lines.append(line);line=word
            else:line=candidate
        lines.append(line)
    return lines
def frame(screen,num,title,sub):
    im=Image.open(ROOT/'screens'/f'{screen}.png').convert('RGB')
    bg=im.resize((W,H)).filter(ImageFilter.GaussianBlur(35))
    bg=Image.blend(bg,Image.new('RGB',(W,H),'#08271e'),.91)
    d=ImageDraw.Draw(bg)
    d.rounded_rectangle((36,30,69,63),radius=9,fill='#d4af61')
    d.line((45,52,59,40),fill='#123a2b',width=3)
    d.text((82,32),'AgriFarma',font=font(25,True),fill='#f5f2e8')
    d.text((1034,39),'FIELD NOTES  /  '+num,font=font(13,True),fill='#b4c8b8')
    d.line((36,82,1244,82),fill='#345447',width=1)
    d.text((40,159),'INTERACTIVE FARM LAB',font=font(14,True),fill='#d4af61')
    y=202
    for line in wrap(d,title,font(43,True),410):
        d.text((38,y),line,font=font(43,True),fill='#fff8e6');y+=54
    y+=22
    for line in wrap(d,sub,font(21),385):
        d.text((40,y),line,font=font(21),fill='#c9d9cb');y+=30
    if num=='07':
        for line in wrap(d,'github.com/BayazidHabibSiddikee/\nSemi-Autonomous-Weeding-Robot',font(14),400):
            d.text((40,y+20),line,font=font(14),fill='#e0bb73');y+=22
    d.rounded_rectangle((466,122,1244,618),radius=18,fill='#294b3c',outline='#63816c',width=1)
    thumb=im.resize((754,471),Image.Resampling.LANCZOS)
    bg.paste(thumb,(478,134))
    d.text((40,650),'AGRICULTURE  /  ROBOTICS  /  LEARNING',font=font(13,True),fill='#b4c8b8')
    for i in range(7):
        d.rounded_rectangle((600+i*91,658,676+i*91,662),radius=2,fill='#d4af61' if i<int(num) else '#345447')
    return bg
with tempfile.TemporaryDirectory(prefix='agrifarma-render-') as tmp:
    tmp=Path(tmp)
    captions=[]
    for i,(screen,num,title,sub,voice) in enumerate(chapters):
        frame(screen,num,title,sub).save(tmp/f'{i}.png')
        run('espeak-ng','-v','en-us','-s','155','-p','43','-w',tmp/f'{i}.wav',voice)
        duration=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',str(tmp/f'{i}.wav')]))
        # Fit each voice passage into its ten second chapter, with a short lead in.
        speed=max(1,duration/9.2)
        run('ffmpeg','-y','-loglevel','error','-i',tmp/f'{i}.wav','-af',f'atempo={speed:.5f},adelay=350|350,apad,atrim=duration=10,afade=t=out:st=9.7:d=0.3','-ar','48000','-ac','2',tmp/f'{i}-mix.wav')
        run('ffmpeg','-y','-loglevel','error','-loop','1','-i',tmp/f'{i}.png','-i',tmp/f'{i}-mix.wav',
            '-vf',"scale=1408:792,zoompan=z='min(zoom+0.00012,1.035)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1280x720:fps=24,fade=t=in:st=0:d=0.25,fade=t=out:st=9.75:d=0.25",
            '-t','10','-c:v','libx264','-preset','fast','-crf','23','-pix_fmt','yuv420p','-threads','2','-c:a','aac','-b:a','128k',tmp/f'{i}.mp4')
        captions.append(f'{i+1}\n{stamp(i*10,350)} --> {stamp((i+1)*10)}\n{voice}\n')
    (tmp/'concat.txt').write_text(''.join(f"file '{tmp}/{i}.mp4'\n" for i in range(len(chapters))))
    run('ffmpeg','-y','-loglevel','error','-f','concat','-safe','0','-i',tmp/'concat.txt','-c','copy','-movflags','+faststart',ROOT/'AgriFarma-trailer.mp4')
    (ROOT/'AgriFarma-trailer.srt').write_text('\n'.join(captions))
