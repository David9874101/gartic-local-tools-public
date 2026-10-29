"""Experimental py3-pinterest 2.0.0 bridge; read-only search, manual login."""
import argparse, json, os, sys, tempfile, urllib.parse
from http.server import HTTPServer
from server import Handler, EXTENSION
from py3pin.Pinterest import Pinterest
from browser_login import launch_browser
import requests

def normalize(pins):
    found={}
    for pin in pins if isinstance(pins,list) else []:
        if not isinstance(pin,dict):continue
        sizes=pin.get('images') or (pin.get('media') or {}).get('images') or {}
        if not isinstance(sizes,dict):continue
        candidates=[]
        for item in sizes.values():
            if not isinstance(item,dict):continue
            url=item.get('url','')
            try:
                u=urllib.parse.urlsplit(url)
                if u.scheme!='https' or u.hostname!='i.pinimg.com':continue
                candidates.append((int(item.get('width') or 0),url))
            except (ValueError,TypeError):continue
        candidates.sort()
        if candidates:
            key=str(pin.get('id') or candidates[-1][1])
            found[key]={'id':key,'title':str(pin.get('title') or pin.get('grid_title') or 'Pinterest')[:160],'preview':candidates[0][1],'full':candidates[-1][1]}
        if len(found)>=50:break
    return list(found.values())

def bounded_client(root):
    p=Pinterest(cred_root=root,email='temporary-session')
    p.http.cookies.clear()
    original=p.http.request
    def request(method,url,**kwargs):
        u=urllib.parse.urlsplit(url)
        if method.upper()!='GET' or u.scheme!='https' or u.hostname!='www.pinterest.com':
            raise ValueError('Solo se permiten consultas de lectura a Pinterest')
        kwargs['timeout']=(5,18)
        kwargs['allow_redirects']=False
        response=original(method,url,**kwargs)
        if 300<=response.status_code<400:raise ValueError('Pinterest solicita navegación o login')
        return response
    p.http.request=request
    return p

client=None
anonymous=False
class Py3Handler(Handler):
    def trusted(self):
        return self.headers.get('Host') in ('localhost:8766','127.0.0.1:8766') and self.headers.get('Origin')=='chrome-extension://'+EXTENSION
    def do_GET(self):
        if not self.trusted():return self.send(403,{'error':'Origen no permitido'})
        u=urllib.parse.urlsplit(self.path)
        if u.path=='/status':return self.send(200,{'connected':bool(client.http.cookies.get_dict()),'method':'py3-pinterest'})
        if u.path!='/search':return self.send(404,{'error':'Ruta no encontrada'})
        if not anonymous and not client.http.cookies.get_dict():return self.send(401,{'error':'Reinicia py3_server.py e inicia sesión.'})
        q=urllib.parse.parse_qs(u.query).get('q',[''])[0].strip()[:140]
        if not q:return self.send(400,{'error':'Escribe una búsqueda'})
        try:
            pins=client.search(scope='pins',query=q,page_size=25,reset_bookmark=True)
            return self.send(200,{'images':normalize(pins)})
        except requests.HTTPError as e:
            code=e.response.status_code
            message={401:'Sesión rechazada. Reinicia el servicio e inicia sesión.',403:'Pinterest rechazó el método no oficial. Prueba el método por pestaña.',429:'Límite de Pinterest. Espera antes de volver a buscar.'}.get(code,'Pinterest devolvió HTTP '+str(code))
            return self.send(502,{'error':message})
        except requests.Timeout:return self.send(504,{'error':'Pinterest no respondió a tiempo.'})
        except (ValueError,KeyError,TypeError):return self.send(502,{'error':'Respuesta incompatible con py3-pinterest 2.0.0; puede haber cambiado Pinterest.'})
        except Exception:return self.send(502,{'error':'Falló la consulta de py3-pinterest.'})
    def do_POST(self):
        if not self.trusted():return self.send(403,{'error':'Origen no permitido'})
        if self.path=='/logout':
            client.http.cookies.clear();return self.send(200,{'connected':False})
        return self.send(404,{'error':'Login manual desde la terminal del servicio'})

def main():
    global client, anonymous
    parser=argparse.ArgumentParser(description='Buscador local con Brave o navegador predeterminado')
    parser.add_argument('--anonymous',action='store_true')
    parser.add_argument('--browser',choices=['brave','default'],default='brave')
    args=parser.parse_args()
    if len(EXTENSION)!=32 or any(c not in 'abcdefghijklmnop' for c in EXTENSION):
        raise SystemExit('Configura GARTIC_EXTENSION_ID con el ID de la extensión.')
    # Reserve the port before authentication so a second copy cannot prompt for login.
    server=HTTPServer(('127.0.0.1',8766),Py3Handler)
    with tempfile.TemporaryDirectory(prefix='gartic-py3-') as root:
        client=bounded_client(root)
        anonymous=args.anonymous
        if anonymous:
            print('Modo experimental sin login en localhost:8766. Si Pinterest lo rechaza, reinicia sin --anonymous.')
            try:server.serve_forever()
            except KeyboardInterrupt:pass
            finally:client.http.close();server.server_close()
            return
        driver=None
        try:
            driver=launch_browser(args.browser)
            driver.set_page_load_timeout(45)
            driver.get('https://www.pinterest.com/login/')
            print('Inicia sesión manualmente en el navegador recién abierto. No cierres esa ventana todavía.')
            input('Cuando veas tu cuenta iniciada, vuelve aquí y pulsa Enter: ')
            u=urllib.parse.urlsplit(driver.current_url)
            if u.scheme!='https' or u.hostname not in ('www.pinterest.com','pinterest.com'):
                raise ValueError('Debes terminar el login en Pinterest.')
            cookies=[c for c in driver.get_cookies() if c.get('domain','').lstrip('.') in ('pinterest.com','www.pinterest.com')]
            if not any(c['name']=='_pinterest_sess' for c in cookies):
                raise ValueError('No se detectó una sesión de Pinterest. Termina el login y vuelve a intentar.')
            client.user_agent=driver.execute_script('return navigator.userAgent')
            for c in cookies:client.http.cookies.set(c['name'],c['value'],domain=c['domain'],path=c.get('path','/'),secure=True)
            # Session cookies intentionally stay in RAM; never call registry.update_all.
        except Exception as e:
            client.http.cookies.clear();server.server_close()
            print('No se pudo iniciar la sesión local ('+type(e).__name__+'). Comprueba el navegador, el login y la conexión.');
            if isinstance(e,ValueError):print(str(e))
            return
        finally:
            if driver:driver.quit()
        print('Sesión cargada (búsqueda aún no verificada). Servicio py3 en localhost:8766. Ctrl+C para terminar.')
        try:server.serve_forever()
        except KeyboardInterrupt:pass
        finally:client.http.cookies.clear();client.http.close();server.server_close()
if __name__=='__main__':main()
