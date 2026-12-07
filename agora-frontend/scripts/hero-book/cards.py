from PIL import Image, ImageDraw, ImageFont, ImageFilter
import sys, os
PUB = sys.argv[1]; OUT = sys.argv[2]
F = 'C:/Windows/Fonts/'
def f(name, size): return ImageFont.truetype(F + name, size)
projects = [
 dict(cat='TCC', title='AgroSense: Monitoramento Hídrico de Solo via LoRaWAN', author='Lucas Almeida',
      desc='Rede de sensores de baixo consumo para coleta de umidade e temperatura em lavouras.', views='418', dl='64', grade='9,6', img='project-1.jpg'),
 dict(cat='Iniciação Científica', title='Triagem Radiográfica Assistida por Visão Computacional', author='Beatriz Nogueira',
      desc='Redes convolucionais leves para apoio à triagem de exames torácicos.', views='612', dl='93', grade='9,8', img='project-2.jpg'),
 dict(cat='UPX', title='EcoRota: Otimização de Coleta Seletiva Urbana', author='Rafael Mendes',
      desc='Conecta cooperativas de reciclagem a pontos geradores com rotas dinâmicas.', views='329', dl='47', grade='9,3', img='project-3.jpg'),
]
W, H, R, S = 900, 1010, 44, 2  # supersample
INK=(23,34,28); MUTED=(93,104,96); ACC=(10,92,47); ACCBG=(232,241,234); PANEL=(252,251,247)
def wrap(d, text, font, width):
    words, lines, cur = text.split(), [], ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if d.textlength(t, font=font) <= width: cur = t
        else: lines.append(cur); cur = w
    lines.append(cur); return lines
for i, p in enumerate(projects, 1):
    w, h = W*S, H*S
    card = Image.new('RGBA', (w, h), PANEL + (255,))
    d = ImageDraw.Draw(card)
    ih = int(h*0.48)
    im = Image.open(os.path.join(PUB, 'showcase', p['img'])).convert('RGB')
    sc = max(w/im.width, ih/im.height); im = im.resize((int(im.width*sc)+1, int(im.height*sc)+1), Image.LANCZOS)
    card.paste(im.crop(((im.width-w)//2, (im.height-ih)//2, (im.width-w)//2+w, (im.height-ih)//2+ih)), (0, 0))
    pad = 56*S; y = ih + 44*S
    # chip + grade
    cf = f('segoeuib.ttf', 26*S); tw = d.textlength(p['cat'], font=cf)
    d.rounded_rectangle((pad, y, pad+tw+40*S, y+50*S), radius=25*S, fill=ACCBG)
    d.text((pad+20*S, y+25*S), p['cat'], font=cf, fill=ACC, anchor='lm')
    gf = f('segoeuib.ttf', 30*S); g = p['grade']
    gx = w - pad - d.textlength(g, font=gf)
    d.text((w-pad, y+25*S), g, font=gf, fill=INK, anchor='rm')
    import math
    cx, cy, ro, ri = gx - 30*S, y + 25*S, 17*S, 7*S
    pts = [(cx + (ro if k%2==0 else ri)*math.sin(k*math.pi/5), cy - (ro if k%2==0 else ri)*math.cos(k*math.pi/5)) for k in range(10)]
    d.polygon(pts, fill=(245,180,30))
    y += 84*S
    tf = f('georgiab.ttf', 44*S)
    for line in wrap(d, p['title'], tf, w-2*pad)[:3]:
        d.text((pad, y), line, font=tf, fill=INK); y += 56*S
    y += 14*S
    df = f('segoeui.ttf', 28*S)
    for line in wrap(d, p['desc'], df, w-2*pad)[:2]:
        d.text((pad, y), line, font=df, fill=MUTED); y += 40*S
    # footer
    fy = h - 96*S
    d.line((pad, fy-30*S, w-pad, fy-30*S), fill=(226,223,211), width=2*S)
    d.rounded_rectangle((pad, fy, pad+56*S, fy+56*S), radius=14*S, fill=ACC)
    d.text((pad+28*S, fy+28*S), p['author'][0], font=f('segoeuib.ttf', 28*S), fill='white', anchor='mm')
    af = f('segoeuisl.ttf', 28*S); d.text((pad+76*S, fy+28*S), p['author'], font=af, fill=MUTED, anchor='lm')
    sf = f('segoeui.ttf', 26*S); stat = f"{p['views']} visualizações"
    d.text((w-pad, fy+28*S), stat, font=sf, fill=MUTED, anchor='rm')
    mask = Image.new('L', (w, h), 0); ImageDraw.Draw(mask).rounded_rectangle((0,0,w-1,h-1), radius=R*S, fill=255)
    card.putalpha(mask)
    card.resize((W, H), Image.LANCZOS).save(os.path.join(OUT, f'card{i}.png'))
print('ok')
