# Animação do livro da home

Gera os quadros de `public/book-frames/` (300 quadros, 30 fps) a partir de uma cena 3D.

1. Cards com o texto dos projetos em destaque:
   `python cards.py ../../public <pasta_assets>` e copie `page.png` para `<pasta_assets>`
2. Render (Blender 5.x, EEVEE):
   `blender -b --factory-startup -P scene.py -- <pasta_assets> <pasta_png> full`
   (use `preview 1 150 300` no lugar de `full` para testar alguns quadros em 960x540)
3. Webp do site, pôsteres e tabela de movimento:
   `python export.py <pasta_png> ../../public/book-frames 62`
   e cole o conteúdo de `motion.txt` em `FRAME_MOTION` (`src/features/home/hero/bookFrames.ts`).

Se mudar a quantidade de quadros, atualize `TOTAL_FRAMES` no mesmo arquivo.
