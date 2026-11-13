# Capas · Genera el instalable experimental desde el commit actual del worktree (git archive: solo lo confirmado), con LEEME y huellas.
# python -I -X utf8 tests/lab/capas-paquete-crear.py [pruebas.json]   (no sobrescribe: falla si la carpeta ya existe)
import subprocess,os,io,zipfile,json,hashlib,datetime,sys,re
WT=r'C:/GarticPhoneMod/glt-capas-multicapa-wt';DIST=r'C:/GarticPhoneMod/dist';N='glt-4.7.0-capas-composicion-exp4';OUT=os.path.join(DIST,N)
assert not os.path.exists(OUT),'ya existe'
g=lambda *a:subprocess.run(['git','-C',WT,*a],check=True,capture_output=True).stdout
assert g('status','--porcelain').strip()==b'','worktree con cambios'
commit=g('rev-parse','HEAD').decode().strip()
raiz=['background.js','canvas-shortcuts.js','content.js','core-backup.js','core-context.js','core-lifecycle.js','core-windows.js','core.js','manifest.json','oauth.html','oauth.js','pen-input-global.js','pinterest-bridge.js','pixiv-bridge.js','pixiv-rules.json','rednote-bridge.js','style.css']
z=zipfile.ZipFile(io.BytesIO(g('archive','--format=zip','HEAD','Core','Modulos',*raiz)))
os.makedirs(OUT);z.extractall(OUT)
mf=os.path.join(OUT,'manifest.json');m=json.load(open(mf,encoding='utf8'))
m['name']='Gartic Local Tools v4.7.0 Capas composición exp4 (experimental)';m['version_name']='4.7.0 Capas composición exp4'
open(mf,'w',encoding='utf8',newline='').write(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
leeme='''# GLT 4.7.0 · Capas · composición exp4 (EXPERIMENTAL, solo local)

Rama `exp/glt-capas-multicapa-integracion`, commit `%s`. Sustituye a exp3. No es una versión para publicar ni sustituye a la estable.

## Qué trae
El plan de publicación de la composición (borrador entre capas) se calcula en un **documento oculto de la extensión** (`chrome.offscreen`), no en la página. Funciona con Brave Shields activo sin cambiar ningún ajuste de privacidad. Permiso nuevo: `offscreen`.

## Instalar
1. `chrome://extensions` (o `brave://extensions`) → «Modo de desarrollador» → «Cargar descomprimida» → esta carpeta.
2. Si hay otra copia de GLT activa, desactívala antes (dos copias en la misma página se estorban).

## Usar
1. En Core: «▤ CAPAS (EXPERIMENTAL)» → «Activar capas» y «Repintado multicapa (experimental)». **Los dos vienen desactivados.**
2. Dibuja por capas. Si un borrador de una capa superior toca lo de debajo, el panel muestra «Composición: N operaciones · ≈T s» cuando el plan está listo, o el motivo exacto si no se puede publicar.
3. El envío sale solo cuando el reloj del turno lo exige (partida individual con velocidad conocida) o con «Enviar ahora». «Listo» nunca lo pulsa GLT.
4. «Más» → «Exportar diagnóstico de composición» guarda el plan, la sonda del ráster y el estado de cada operación.

## Se bloquea, con su motivo
Más de 400 operaciones o de 24 borradores; opacidad de capa; formas, lazo y relleno; turno con heredado o fondo; algo ya enviado en el turno; sin reloj o sin tiempo; ráster sin validar (lienzo sin acelerar, Skia Graphite); navegador sin `chrome.offscreen`.

## Estado
Validado **solo en local** (Gartic simulado): Chrome, Brave con y sin Shields. **Sin probar en Gartic real.** Informe: `docs/architecture/CAPAS_SERVICIO_OCULTO.md` y `CAPAS_ILUSTRACION_PRUEBA.md` en la rama.
'''%commit[:7]
open(os.path.join(OUT,'LEEME_CAPAS_COMPOSICION.md'),'w',encoding='utf8',newline='').write(leeme)
arch={}
for d,_,fs in os.walk(OUT):
    for f in fs:
        p=os.path.join(d,f);r=os.path.relpath(p,OUT).replace('\\','/')
        if r in('VERSION_EXPERIMENTAL.json',):continue
        arch[r]=hashlib.sha256(open(p,'rb').read()).hexdigest()
v={'rama':'exp/glt-capas-multicapa-integracion','commit':commit,'base':'e265acc','fecha':datetime.datetime.now(datetime.timezone.utc).isoformat(),'experimental':True,
 'ajustes':{'capas':'desactivado por defecto','repintado':'desactivado por defecto'},'permisoNuevo':'offscreen',
 'pruebas':json.load(open(sys.argv[1],encoding='utf8')) if len(sys.argv)>1 else {},
 'pendiente':['validación en Gartic real de la integración','ventana normal y perfil del usuario','run-fixtures completo','run-plan','ráster en otro equipo'],
 'manifestCambiado':'solo name y version_name, para distinguir la copia; el resto es idéntico al commit','archivos':dict(sorted(arch.items()))}
open(os.path.join(OUT,'VERSION_EXPERIMENTAL.json'),'w',encoding='utf8',newline='').write(json.dumps(v,ensure_ascii=False,indent=1)+'\n')
print(OUT,len(arch),'archivos',commit)
