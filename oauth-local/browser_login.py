"""Select the login browser without opening the user's existing browser profile."""
import os
import re
import shutil
import sys
from pathlib import Path

def brave_path():
    configured=os.environ.get('GARTIC_BRAVE_PATH','').strip().strip('"')
    if configured:
        if Path(configured).is_file():return configured
        raise ValueError('GARTIC_BRAVE_PATH no apunta a un archivo existente.')
    candidates=[]
    for variable in ('PROGRAMFILES','PROGRAMFILES(X86)','LOCALAPPDATA'):
        root=os.environ.get(variable)
        if root:candidates.append(str(Path(root)/'BraveSoftware/Brave-Browser/Application/brave.exe'))
    candidates+=['/Applications/Brave Browser.app/Contents/MacOS/Brave Browser','/opt/brave.com/brave/brave-browser']
    candidates += [p for name in ('brave-browser','brave','brave-browser-stable') if (p:=shutil.which(name))]
    for candidate in candidates:
        if Path(candidate).is_file():return candidate
    raise ValueError('No se encontró Brave. Instálalo o configura GARTIC_BRAVE_PATH con la ruta de brave.exe.')

def parse_browser_command(command):
    # Only read the executable path; never run registry shell commands or their arguments.
    match=re.match(r'^\s*(?:"([^"]+\.exe)"|(.+?\.exe))(?:\s|$)',command,re.I)
    if not match:raise ValueError('No se reconoce el comando del navegador predeterminado.')
    path=os.path.expandvars(match.group(1) or match.group(2))
    kind={'brave.exe':'brave','msedge.exe':'edge','chrome.exe':'chrome','firefox.exe':'firefox'}.get(Path(path.replace('\\','/')).name.lower())
    if not kind:raise ValueError('Navegador predeterminado no compatible; selecciona --browser brave.')
    return kind,path

def default_browser():
    if sys.platform!='win32':raise ValueError('--browser default solo se detecta automáticamente en Windows. Usa --browser brave.')
    import winreg
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER,r'Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice') as key:
            progid=winreg.QueryValueEx(key,'ProgId')[0]
        with winreg.OpenKey(winreg.HKEY_CLASSES_ROOT,progid+r'\shell\open\command') as key:
            command=winreg.QueryValueEx(key,None)[0]
        kind,path=parse_browser_command(command)
        if not Path(path).is_file():raise ValueError('No existe el ejecutable del navegador predeterminado.')
        return kind,path
    except OSError as exc:raise ValueError('No se pudo detectar el navegador predeterminado. Usa --browser brave.') from exc

def launch_browser(selection='brave'):
    from selenium import webdriver
    kind,path=('brave',brave_path()) if selection=='brave' else default_browser()
    print('Abriendo navegador para login: '+kind+'. Se usará un perfil temporal separado.')
    if kind=='brave':
        from webdriver_manager.chrome import ChromeDriverManager
        from webdriver_manager.core.os_manager import ChromeType
        from selenium.webdriver.chrome.service import Service
        options=webdriver.ChromeOptions();options.binary_location=path
        options.add_argument('--disable-notifications')
        return webdriver.Chrome(service=Service(ChromeDriverManager(chrome_type=ChromeType.BRAVE).install()),options=options)
    if kind=='edge':
        options=webdriver.EdgeOptions();options.binary_location=path
        return webdriver.Edge(options=options)
    if kind=='firefox':
        options=webdriver.FirefoxOptions();options.binary_location=path
        return webdriver.Firefox(options=options)
    options=webdriver.ChromeOptions();options.binary_location=path
    return webdriver.Chrome(options=options)
