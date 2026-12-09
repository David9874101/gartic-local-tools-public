# Orden de dist/ (2026-12-09). Arriba solo: ACTUAL/ (copia del instalable más nuevo, en una ruta FIJA: se carga una vez en
# chrome://extensions y en cada versión nueva basta con «Recargar»; el ID de la extensión y sus datos guardados se conservan),
# LEEME.md (índice), VERSIONES.txt (historial) y archivo/ (todas las versiones, por familias, incluida la actual).
# publicar_actual(carpeta) sustituye ACTUAL por una copia de esa versión archivada y regenera LEEME.md. Lo llama capas-paquete-crear.py.
# python -I -X utf8 tests/lab/dist_orden.py [CARPETA_ARCHIVADA]   (sin argumento: solo regenera LEEME.md)
import os,sys,json,shutil,datetime,hashlib
DIST=r'C:/GarticPhoneMod/dist';ARCH=os.path.join(DIST,'archivo');ACTUAL=os.path.join(DIST,'ACTUAL')
def _huellas(raiz):
    out={}
    for d,_,fs in os.walk(raiz):
        for f in fs:
            p=os.path.join(d,f);out[os.path.relpath(p,raiz).replace('\\','/')]=hashlib.sha256(open(p,'rb').read()).hexdigest()
    return out
def publicar_actual(carpeta):
    carpeta=os.path.abspath(carpeta);assert carpeta.startswith(os.path.abspath(ARCH)),'la versión debe estar en dist/archivo'
    assert os.path.isfile(os.path.join(carpeta,'manifest.json')),'no es una extensión'
    tmp=ACTUAL+'.nuevo'
    if os.path.exists(tmp):shutil.rmtree(tmp)
    shutil.copytree(carpeta,tmp)
    assert _huellas(tmp)==_huellas(carpeta),'la copia no es idéntica'
    if os.path.exists(ACTUAL):shutil.rmtree(ACTUAL)
    os.rename(tmp,ACTUAL)
    generar_leeme()
def generar_leeme():
    v={};mf={}
    if os.path.isdir(ACTUAL):
        try:v=json.load(open(os.path.join(ACTUAL,'VERSION_EXPERIMENTAL.json'),encoding='utf8'))
        except Exception:v={}
        mf=json.load(open(os.path.join(ACTUAL,'manifest.json'),encoding='utf8'))
    L=['# dist · instalables de GLT','',f'Índice generado el {datetime.date.today().isoformat()} por `tests/lab/dist_orden.py`. Historial completo: [VERSIONES.txt](VERSIONES.txt).','',
       '## ▶ ACTUAL (la más nueva)','']
    if mf:
        L+=[f'- **{mf.get("name")}** — `{mf.get("version_name","")}`',f'- Rama `{v.get("rama","?")}`, commit `{str(v.get("commit","?"))[:7]}`, generada {str(v.get("fecha","?"))[:10]}.',
            '- **Instalar (una sola vez):** `chrome://extensions` (o `brave://extensions`) → «Modo de desarrollador» → «Cargar descomprimida» → la carpeta `dist/ACTUAL`.',
            '- **Actualizar:** cuando haya una versión nueva, en `chrome://extensions` pulsa «Recargar» (↻) en GLT. La ruta no cambia, así que se conservan el ID y los datos guardados.',
            '- Si hay otra copia de GLT activa, desactívala antes (dos copias en la misma página se estorban).',
            '- Capas · composición con Chrome 159 / Brave 158: Skia Graphite la bloquea; para usarla, `chrome://flags/#skia-graphite` → «Disabled» y reiniciar (ver VERSIONES.txt, EXP18).','']
    else:L+=['(todavía no hay ninguna)','']
    # Carpetas que siguen arriba porque algo las usa desde su ruta (p. ej. el perfil de pruebas chrome-glt-profile carga la extensión desde
    # dist/glt-4.7.0-beta3-5d1bb0a): archivarlas la dejaría sin extensión.
    otras=[n for n in sorted(os.listdir(DIST)) if os.path.isdir(os.path.join(DIST,n)) and n not in('ACTUAL','archivo') and not n.endswith('.nuevo')]
    if otras:L+=['## En uso desde su ruta (no mover)','']+[f'- `{n}/` — la carga el perfil de pruebas del laboratorio (`chrome-glt-profile`); archivarla lo dejaría sin extensión.' if n=='glt-4.7.0-beta3-5d1bb0a' else f'- `{n}/`' for n in otras]+['']
    L+=['## Archivo (todas las versiones, por familias)','','| Familia | Elementos | Más reciente |','|---|---:|---|']
    import re
    for fam in sorted(os.listdir(ARCH)) if os.path.isdir(ARCH) else []:
        p=os.path.join(ARCH,fam)
        if not os.path.isdir(p):continue
        # Más reciente = el paquete generado más tarde (fecha de su manifest.json; si no lo tiene, la de la carpeta o el archivo).
        fecha=lambda n:os.path.getmtime(os.path.join(p,n,'manifest.json')) if os.path.isfile(os.path.join(p,n,'manifest.json')) else os.path.getmtime(os.path.join(p,n))
        items=sorted(os.listdir(p),key=fecha)
        dirs=[n for n in items if os.path.isdir(os.path.join(p,n)) and n.startswith('glt-')] or [n for n in items if os.path.isdir(os.path.join(p,n))]
        L.append(f'| `archivo/{fam}/` | {len(items)} | `{(dirs or items or ["—"])[-1]}` |')
    L+=['','Movimientos registrados en `archivo/MOVIMIENTOS.txt` (para deshacerlos). Nada se borra: las versiones antiguas solo se archivan.','']
    open(os.path.join(DIST,'LEEME.md'),'w',encoding='utf8',newline='').write('\n'.join(L))
if __name__=='__main__':
    if len(sys.argv)>1:publicar_actual(sys.argv[1])
    else:generar_leeme()
    print(open(os.path.join(DIST,'LEEME.md'),encoding='utf8').read())
