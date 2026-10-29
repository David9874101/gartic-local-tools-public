"""Local Pinterest OAuth companion. Python 3.10+, standard library only."""
import base64, json, os, secrets, time, urllib.parse, urllib.request, urllib.error
from http.server import HTTPServer, BaseHTTPRequestHandler
APP_ID=os.environ.get('PINTEREST_APP_ID','')
SECRET=os.environ.get('PINTEREST_APP_SECRET','')
EXTENSION=os.environ.get('GARTIC_EXTENSION_ID','')
REDIRECT='http://localhost:8765/callback'
ORIGIN='chrome-extension://'+EXTENSION
session={}
pending={}
def api(url, data=None, headers=None):
    req=urllib.request.Request(url,data=data,headers=headers or {})
    with urllib.request.urlopen(req,timeout=20) as r:
        return json.load(r)
def valid():
    return bool(session.get('access_token')) and time.time()<session.get('expires_at',0)
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass  # Never log callback codes or tokens.
    def send(self,code,payload):
        body=json.dumps(payload).encode()
        self.send_response(code)
        self.send_header('Content-Type','application/json')
        self.send_header('Cache-Control','no-store')
        self.send_header('Referrer-Policy','no-referrer')
        if self.headers.get('Origin')==ORIGIN:
            self.send_header('Access-Control-Allow-Origin',ORIGIN)
        self.send_header('Content-Length',str(len(body)))
        self.end_headers();self.wfile.write(body)
    def trusted(self):
        return self.headers.get('Host') in ('localhost:8765','127.0.0.1:8765') and self.headers.get('Origin')==ORIGIN
    def do_OPTIONS(self):
        if not self.trusted():return self.send(403,{'error':'Origen no permitido'})
        self.send_response(204)
        self.send_header('Access-Control-Allow-Origin',ORIGIN)
        self.send_header('Access-Control-Allow-Methods','GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers','Content-Type')
        self.end_headers()
    def do_POST(self):
        if not self.trusted():return self.send(403,{'error':'Origen no permitido'})
        if self.path=='/login':
            state=secrets.token_urlsafe(32);pending.clear();pending.update(state=state,until=time.time()+600)
            url='https://www.pinterest.com/oauth/?'+urllib.parse.urlencode(dict(client_id=APP_ID,redirect_uri=REDIRECT,response_type='code',scope='boards:read,pins:read',state=state))
            return self.send(200,{'url':url})
        if self.path=='/logout':
            session.clear();pending.clear();return self.send(200,{'connected':False})
        self.send(404,{'error':'Ruta no encontrada'})
    def do_GET(self):
        u=urllib.parse.urlsplit(self.path);q=urllib.parse.parse_qs(u.query)
        if u.path=='/callback':
            if self.headers.get('Host')!='localhost:8765':return self.send(403,{'error':'Host inválido'})
            state=q.get('state',[''])[0]
            if not pending.get('state') or time.time()>pending['until'] or not secrets.compare_digest(state,pending['state']):return self.send(400,{'error':'Solicitud vencida o estado inválido. Vuelve a conectar.'})
            pending.clear()
            if 'error' in q or not q.get('code'):return self.send(400,{'error':'Autorización cancelada. Vuelve a Gartic.'})
            try:
                data=urllib.parse.urlencode(dict(grant_type='authorization_code',code=q['code'][0],redirect_uri=REDIRECT)).encode()
                token=api('https://api.pinterest.com/v5/oauth/token',data,{'Authorization':'Basic '+base64.b64encode((APP_ID+':'+SECRET).encode()).decode(),'Content-Type':'application/x-www-form-urlencoded'})
                if not token.get('access_token'):raise ValueError()
                session.clear();session.update(access_token=token['access_token'],expires_at=time.time()+int(token.get('expires_in',3600))-30)
                return self.send(200,{'mensaje':'Pinterest conectado. Cierra esta pestaña y vuelve a Gartic.'})
            except Exception:return self.send(502,{'error':'No se pudo completar OAuth. Revisa credenciales y URL de retorno.'})
        if not self.trusted():return self.send(403,{'error':'Origen no permitido'})
        if u.path=='/status':return self.send(200,{'connected':valid()})
        if u.path=='/search':
            if not valid():return self.send(401,{'error':'Conecta Pinterest; la sesión local no existe o venció.'})
            term=q.get('q',[''])[0].strip()[:140]
            if not term:return self.send(400,{'error':'Escribe una búsqueda'})
            try:
                result=api('https://api.pinterest.com/v5/search/partner/pins?'+urllib.parse.urlencode({'term':term}),headers={'Authorization':'Bearer '+session['access_token']})
                images=[]
                for pin in result.get('items',[]):
                    media=pin.get('media') or {};sizes=media.get('images') or {};candidates=[]
                    for item in sizes.values():
                        if not isinstance(item,dict):continue
                        url=item.get('url','');parsed=urllib.parse.urlsplit(url)
                        if parsed.scheme=='https' and parsed.hostname=='i.pinimg.com':candidates.append((int(item.get('width') or 0),url))
                    candidates.sort()
                    if candidates:images.append(dict(id=str(pin.get('id','')),title=pin.get('title') or 'Pinterest',preview=candidates[0][1],full=candidates[-1][1]))
                return self.send(200,{'images':images})
            except urllib.error.HTTPError as e:
                if e.code==401:session.clear()
                msg={401:'Autorización vencida. Conecta de nuevo.',403:'Pinterest no autoriza esta búsqueda. Revisa acceso beta y permisos de la app.',429:'Pinterest limitó las solicitudes. Intenta más tarde.'}.get(e.code,'Error de API de Pinterest: '+str(e.code))
                return self.send(e.code,{'error':msg})
            except Exception:return self.send(502,{'error':'No se pudo consultar Pinterest'})
        self.send(404,{'error':'Ruta no encontrada'})
if __name__=='__main__':
    if not APP_ID or not SECRET or len(EXTENSION)!=32 or any(c not in 'abcdefghijklmnop' for c in EXTENSION):
        raise SystemExit('Configura PINTEREST_APP_ID, PINTEREST_APP_SECRET y GARTIC_EXTENSION_ID en el entorno.')
    print('Servicio local activo en localhost:8765. Tokens solo en RAM. Ctrl+C para detener.')
    HTTPServer(('127.0.0.1',8765),Handler).serve_forever()
