"""Assemble a Windows x64 preview from a verified 0.9.21 runtime. Run in repo root on Linux."""
import hashlib,json,os,shutil,subprocess,sys,zipfile
from pathlib import Path as P
base=P(sys.argv[1]).resolve()
assert hashlib.sha256(base.read_bytes()).hexdigest()=='8acf64cce513c9b25e9ad9533610c15e675cc3d7186563375f887411705a075a'
stage=P('dist/rocket-stage')
stage.mkdir(parents=True,exist_ok=False)
win=stage/'win'
with zipfile.ZipFile(base) as z:z.extractall(win)
res=win/'resources'
pack=stage/'pack'
asar='node_modules/.bin/asar'
subprocess.run([asar,'extract',res/'app.asar',pack],check=True)
for folder in ['app','assets']:shutil.copytree(folder,pack/folder,dirs_exist_ok=True)
data=json.loads((pack/'package.json').read_text())
data.update(name='rocket-dive',productName='Rocket Dive')
(pack/'package.json').write_text(json.dumps(data))
subprocess.run([asar,'pack',pack,res/'app.asar','--unpack-dir','node_modules/@koromix/koffi-win32-x64'],check=True)
(res/'app-update.yml').unlink()
(win/'Opensky.exe').rename(win/'RocketDive.exe')
shutil.copy('assets/rocket.ico',win)
shutil.copy('ROCKET-DIVE.md',win)
voice=res/'Emma'
shutil.copytree('Emma',voice,ignore=shutil.ignore_patterns('.bin','.cache','*.map','*.log'))
native=voice/'node_modules/onnxruntime-node/bin/napi-v3'
for item in native.iterdir():
 if item.name!='win32' and item.is_dir():shutil.rmtree(item)
for item in (native/'win32').iterdir():
 if item.name!='x64' and item.is_dir():shutil.rmtree(item)
for target in [native/'win32/x64/onnxruntime_binding.node',voice/'model/onnx/model_quantized.onnx',voice/'node_modules/kokoro-js/voices/bf_emma.bin',voice/'node_modules/@img/sharp-win32-x64/lib/sharp-win32-x64.node']:
 assert target.is_file(),target
nsi=stage/'install.nsi'
with nsi.open('w') as f:
 f.write(P('scripts/rocket.nsi').read_text())
 for p in sorted(win.rglob('*'),reverse=True):
  name=str(p.relative_to(win)).replace('/','\\').replace('$','$$')
  assert len(name)<190 and '"' not in name,name
  print((' RMDir' if p.is_dir() else ' Delete')+' "$INSTDIR\\'+name+'"',file=f)
 print(' Delete "$INSTDIR\\Uninstall.exe"\n RMDir "$INSTDIR"\nSectionEnd',file=f)
subprocess.run([os.environ.get('MAKENSIS','makensis'),'-V3',nsi],check=True)
