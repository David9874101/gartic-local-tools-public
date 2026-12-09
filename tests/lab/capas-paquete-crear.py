# Capas · Genera el instalable experimental desde el commit actual del worktree (git archive: solo lo confirmado), con LEEME y huellas.
# python -I -X utf8 tests/lab/capas-paquete-crear.py [pruebas.json] [expN]   (por defecto exp4; no sobrescribe: falla si la carpeta ya existe)
# Sale en dist/archivo/capas-composicion/<nombre> y se publica como dist/ACTUAL (ruta fija) con dist/LEEME.md regenerado (dist_orden.py).
import subprocess,os,io,zipfile,json,hashlib,datetime,sys,re
WT=(sys.argv[3] if len(sys.argv)>3 else r'C:/GarticPhoneMod/glt-capas-multicapa-wt');DIST=r'C:/GarticPhoneMod/dist';EXP=sys.argv[2] if len(sys.argv)>2 else 'exp4';assert re.fullmatch(r'exp\d+',EXP);N='glt-4.7.0-capas-composicion-'+EXP;OUT=os.path.join(DIST,'archivo','capas-composicion',N)# dist ordenado (2026-12-09): ver dist_orden.py
assert not os.path.exists(OUT),'ya existe'
g=lambda *a:subprocess.run(['git','-C',WT,*a],check=True,capture_output=True).stdout
assert g('status','--porcelain').strip()==b'','worktree con cambios'
commit=g('rev-parse','HEAD').decode().strip();rama=g('rev-parse','--abbrev-ref','HEAD').decode().strip()
raiz=['background.js','canvas-shortcuts.js','content.js','core-backup.js','core-context.js','core-lifecycle.js','core-windows.js','core.js','manifest.json','oauth.html','oauth.js','pen-input-global.js','pinterest-bridge.js','pixiv-bridge.js','pixiv-rules.json','rednote-bridge.js','style.css']
z=zipfile.ZipFile(io.BytesIO(g('archive','--format=zip','HEAD','Core','Modulos',*raiz)))
os.makedirs(OUT);z.extractall(OUT)
mf=os.path.join(OUT,'manifest.json');m=json.load(open(mf,encoding='utf8'))
m['name']=f'Gartic Local Tools v4.7.0 Capas composición {EXP} (experimental)';m['version_name']=f'4.7.0 Capas composición {EXP}'
open(mf,'w',encoding='utf8',newline='').write(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
leeme='''# GLT 4.7.0 · Capas · composición %s (EXPERIMENTAL, solo local)

Rama `%s`, commit `%s`. Sustituye a la versión anterior. No es una versión para publicar ni sustituye a la estable.

## Qué trae
El plan de publicación de la composición (borrador entre capas) se calcula en un **documento oculto de la extensión** (`chrome.offscreen`), no en la página. Funciona con Brave Shields activo sin cambiar ningún ajuste de privacidad. Permiso nuevo: `offscreen`.

## Instalar
1. `chrome://extensions` (o `brave://extensions`) → «Modo de desarrollador» → «Cargar descomprimida» → esta carpeta.
2. Si hay otra copia de GLT activa, desactívala antes (dos copias en la misma página se estorban).

## Usar
1. En Core: «▤ CAPAS (EXPERIMENTAL)» → «Activar capas» y «Repintado multicapa (experimental)». **Los dos vienen desactivados.**
2. Dibuja por capas. Si un borrador de una capa superior toca lo de debajo, el panel muestra «Composición: N operaciones · ≈T s» cuando el plan está listo, o el motivo exacto si no se puede publicar.
3. Con «Enviar las capas a Gartic automáticamente» activado, el envío sale solo cuando el reloj del turno lo exige (partida individual con velocidad conocida). **Desactivado, nada sale sin «Enviar ahora»** (tampoco la capa en vivo ni la continuación de un envío parcial). «Enviar ahora» solo aparece con el plan listo. «Listo» nunca lo pulsa GLT.
3b. OBRA MAESTRA (turno sin límite): si el reloj de Gartic está detenido y estás solo en la sala, el panel dice «Turno sin límite» y la composición se publica con «Enviar ahora», sin contador. Si el reloj arranca (decisión del anfitrión), pasa a desconocido y se bloquea; si ya estaba enviando, el envío sigue y el turno acaba ≈37 s después.
4. «Más» → «Exportar diagnóstico de composición» guarda el plan, la sonda del ráster y el estado de cada operación.

## Se bloquea, con su motivo
Más de 400 operaciones (tras la optimización exacta, que solo se aplica si el plan base supera 400) o de 24 borradores; opacidad de capa; formas, lazo y relleno; turno con heredado o fondo; algo ya enviado en el turno; sin reloj o sin tiempo; ráster sin validar (lienzo sin acelerar, Skia Graphite); navegador sin `chrome.offscreen`.

## Estado
Validado **solo en local** (Gartic simulado): Chrome, Brave con y sin Shields. **Sin probar en Gartic real.** Informe: `docs/architecture/CAPAS_SERVICIO_OCULTO.md` y `CAPAS_ILUSTRACION_PRUEBA.md` en la rama.
'''%(EXP,rama,commit[:7])
open(os.path.join(OUT,'LEEME_CAPAS_COMPOSICION.md'),'w',encoding='utf8',newline='').write(leeme)
arch={}
for d,_,fs in os.walk(OUT):
    for f in fs:
        p=os.path.join(d,f);r=os.path.relpath(p,OUT).replace('\\','/')
        if r in('VERSION_EXPERIMENTAL.json',):continue
        arch[r]=hashlib.sha256(open(p,'rb').read()).hexdigest()
v={'rama':rama,'commit':commit,'base':'e265acc','fecha':datetime.datetime.now(datetime.timezone.utc).isoformat(),'experimental':True,
 'ajustes':{'capas':'desactivado por defecto','repintado':'desactivado por defecto'},'permisoNuevo':'offscreen',
 'pruebas':json.load(open(sys.argv[1],encoding='utf8')) if len(sys.argv)>1 else {},
 'pendiente':['validación en Gartic real de la integración','ventana normal y perfil del usuario','run-fixtures completo','run-plan','ráster en otro equipo'],
 'manifestCambiado':'solo name y version_name, para distinguir la copia; el resto es idéntico al commit','archivos':dict(sorted(arch.items()))}
open(os.path.join(OUT,'VERSION_EXPERIMENTAL.json'),'w',encoding='utf8',newline='').write(json.dumps(v,ensure_ascii=False,indent=1)+'\n')
print(OUT,len(arch),'archivos',commit)
# La versión nueva pasa a ser dist/ACTUAL (copia idéntica, ruta fija) y se regenera dist/LEEME.md. Lo archivado no se toca.
import importlib.util;_sp=importlib.util.spec_from_file_location('dist_orden',os.path.join(os.path.dirname(os.path.abspath(__file__)),'dist_orden.py'));_m=importlib.util.module_from_spec(_sp);_sp.loader.exec_module(_m);_m.publicar_actual(OUT);print('ACTUAL =',N)
