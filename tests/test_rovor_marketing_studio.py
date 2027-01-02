"""Actual editable vector exports and fail-closed brief/output handling."""
import argparse,ast,hashlib,math,importlib.util,json,os,runpy,shutil,struct,subprocess,sys,tempfile,unittest,wave
from xml.etree import ElementTree as ET
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
SCRIPT=ROOT/"tools"/"rovor_marketing_studio.py"
BRIEF=ROOT/"tools"/"rovor-marketing-brief.json"
class MarketingStudio(unittest.TestCase):
 def test_doctor_is_local_and_non_publishing(self):
  r=subprocess.check_output([sys.executable,str(SCRIPT),"--doctor"],text=True)
  d=json.loads(r);self.assertFalse(d["inference_used"]);self.assertFalse(d["publication"]);self.assertIn("inkscape",d["available"])
 def test_editable_source_always_validates_without_renderer(self):
  tool=runpy.run_path(str(SCRIPT));brief=tool["load_brief"](BRIEF)
  for fmt,size in tool["FORMATS"].items():
   src=tool["svg_for"](brief,fmt)
   xml=ET.fromstring(src)
   self.assertEqual(xml.attrib["viewBox"],f"0 0 {size[0]} {size[1]}")
   self.assertIn("One connected",src)
   self.assertNotIn("<script",src.lower())
   self.assertIn("viewBox=\"0 0 837 601\"",src)
 def test_editable_only_output_rejects_symlinks_and_preserves_ordinary_directories(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)
   empty_target=root/"empty-target";empty_target.mkdir()
   missing_target=root/"missing-target"
   existing_link=root/"existing-link";dangling_link=root/"dangling-link"
   try:
    existing_link.symlink_to(empty_target,target_is_directory=True)
    dangling_link.symlink_to(missing_target,target_is_directory=True)
   except (OSError,NotImplementedError) as e:self.skipTest("Directory symlinks unavailable: "+str(e))
   def run(dest):
    return subprocess.run([sys.executable,str(SCRIPT),"--brief",str(BRIEF),"--output",str(dest),"--editable-only"],capture_output=True,text=True)
   for link in (existing_link,dangling_link):
    with self.subTest(output=link.name):
     result=run(link)
     self.assertNotEqual(result.returncode,0,result.stdout)
     self.assertIn("Refusing to overwrite",result.stderr)
     self.assertTrue(link.is_symlink())
   self.assertEqual(list(empty_target.iterdir()),[])
   self.assertFalse(missing_target.exists())
   fresh=root/"fresh";ordinary_empty=root/"ordinary-empty";ordinary_empty.mkdir()
   for dest in (fresh,ordinary_empty):
    with self.subTest(output=dest.name):
     result=run(dest);self.assertEqual(result.returncode,0,result.stderr)
     manifest=json.loads((dest/"manifest.json").read_text())
     self.assertTrue(manifest["editable_only"]);self.assertIsNone(manifest["motion"])
     self.assertFalse(manifest["inference_used"]);self.assertFalse(manifest["publication"])
     self.assertTrue((dest/"ROVOR-story.svg").is_file())
     snapshot={p.name:p.read_bytes() for p in dest.iterdir()}
     overwrite=run(dest);self.assertNotEqual(overwrite.returncode,0)
     self.assertEqual({p.name:p.read_bytes() for p in dest.iterdir()},snapshot)
 def test_media_layout_is_editable_and_local(self):
  sys.path.insert(0,str(ROOT/"tools"))
  module=runpy.run_path(str(ROOT/"tools"/"rovor_marketing_media.py"))
  src=module["layout"](["Make your","ideas move."])
  self.assertEqual(ET.fromstring(src).attrib["viewBox"],"0 0 1080 1920")
  self.assertIn("Make your",src);self.assertIn('viewBox="0 0 837 601"',src)
  self.assertNotIn("<script",src.lower())
 def test_media_headlines_share_a_safe_size_with_actual_wide_glyphs(self):
  sys.path.insert(0,str(ROOT/"tools"))
  module=runpy.run_path(str(ROOT/"tools"/"rovor_marketing_media.py"))
  for headline in [("W"*20,"M"*20),("The best creative","For local businesses"),("Make your","ideas move.")]:
   src=module["layout"](headline)
   nodes=[n for n in ET.fromstring(src).iter("{http://www.w3.org/2000/svg}text") if n.attrib.get("y") in ("413","510")]
   self.assertEqual(len(nodes),2);self.assertEqual(nodes[0].attrib["font-size"],nodes[1].attrib["font-size"])
   if headline[0].startswith("WW"):self.assertLessEqual(int(nodes[0].attrib["font-size"]),45)
   if not shutil.which("inkscape"):continue
   # Check actual vector text bounds, not a character count approximation.
   src=src.replace('<text x="96" y="413"','<text id="headline-a" x="96" y="413"').replace('<text x="96" y="510"','<text id="headline-b" x="96" y="510"')
   with tempfile.NamedTemporaryFile(mode="w",suffix=".svg") as f:
    f.write(src);f.flush()
    results=subprocess.check_output(["inkscape",f.name,"--query-all"],text=True,stderr=subprocess.DEVNULL)
    boxes=[line.split(",") for line in results.splitlines() if line.startswith("headline-")]
    self.assertEqual(len(boxes),2)
    for _,x,y,width,height in boxes:self.assertLessEqual(float(x)+float(width),984)
 def test_dependency_free_lite_sources_and_audio(self):
  with tempfile.TemporaryDirectory() as tmp:
   out=Path(tmp)/"vectors"
   r=subprocess.run([sys.executable,str(SCRIPT),"--brief",str(BRIEF),"--output",str(out),"--editable-only"],capture_output=True,text=True)
   self.assertEqual(r.returncode,0,r.stderr)
   self.assertTrue((out/"ROVOR-story.svg").is_file());self.assertFalse((out/"ROVOR-story.png").exists())
   self.assertTrue(json.loads((out/"manifest.json").read_text())["editable_only"])
   audio=Path(tmp)/"audio"
   r=subprocess.run([sys.executable,str(ROOT/"tools"/"rovor_audio_lite.py"),"--output",str(audio),"--style","ambient","--seconds","3","--seed","7"],capture_output=True,text=True)
   self.assertEqual(r.returncode,0,r.stderr)
   m=json.loads((audio/"audio-lite-manifest.json").read_text());self.assertFalse(m["imported_recordings"]);self.assertFalse(m["inference_used"])
   with wave.open(str(audio/"ROVOR-Original-Backdrop.wav")) as w:self.assertEqual(w.getnframes(),132300);self.assertEqual(w.getnchannels(),2)
   for f in m["files"]:self.assertEqual(hashlib.sha256((audio/f["filename"]).read_bytes()).hexdigest(),f["sha256"])
 def test_marketing_audio_output_preflight_rejects_root_and_child_symlinks(self):
  # Execute the actual CLI argument and output checks, but stop before any
  # audio synthesis, dependency import, FFmpeg call or file output.
  tree=ast.parse((ROOT/"tools"/"rovor_marketing_audio.py").read_text())
  main=next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=="main")
  end=next(i for i,n in enumerate(main.body) if isinstance(n,ast.Assign) and isinstance(n.targets[0],ast.Name) and n.targets[0].id=="rng")
  main.body=main.body[:end]
  env={"argparse":argparse,"Path":Path,"math":math,"STYLES":["studio"],"shutil":shutil}
  exec(compile(ast.Module(body=[main],type_ignores=[]),"<audio-preflight>","exec"),env)
  def run(dest):
   from unittest.mock import patch
   with patch.object(sys,"argv",["rovor_marketing_audio.py","--output",str(dest)]):
    env["main"]()
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);target=root/"target";target.mkdir();missing=root/"missing"
   linked=root/"linked";dangling=root/"dangling"
   try:
    linked.symlink_to(target,target_is_directory=True)
    dangling.symlink_to(missing,target_is_directory=True)
   except (OSError,NotImplementedError) as e:self.skipTest("Directory symlinks unavailable: "+str(e))
   for link in (linked,dangling):
    with self.subTest(output=link.name):
     with self.assertRaisesRegex(SystemExit,"Refusing to overwrite existing audio output"):run(link)
     self.assertTrue(link.is_symlink())
   self.assertEqual(list(target.iterdir()),[]);self.assertFalse(missing.exists())
   empty=root/"empty";empty.mkdir()
   for dest in (root/"fresh",empty):
    run(dest);self.assertTrue(dest.is_dir());self.assertEqual(list(dest.iterdir()),[])
   for name in ("ROVOR-Original-Backdrop.wav","ROVOR-Scout-SFX.wav","ROVOR-Scout-Original-Mix.wav","audio-manifest.json","ROVOR-SFX-whoosh.wav"):
    for state in ("regular","link","dangling"):
     with self.subTest(name=name,state=state):
      dest=root/(name+"-"+state);dest.mkdir();child=dest/name
      if state=="regular":child.write_bytes(b"unchanged")
      else:child.symlink_to(target if state=="link" else missing)
      with self.assertRaisesRegex(SystemExit,"Refusing to overwrite existing audio output"):run(dest)
      if state=="regular":self.assertEqual(child.read_bytes(),b"unchanged")
      else:self.assertTrue(child.is_symlink())
   self.assertEqual(list(target.iterdir()),[]);self.assertFalse(missing.exists())
 @unittest.skipUnless(importlib.util.find_spec("numpy") and importlib.util.find_spec("scipy"),"Audio synthesis dependencies not installed")
 def test_original_audio_styles_and_effects(self):
  with tempfile.TemporaryDirectory() as tmp:
   out=Path(tmp)/"audio"
   r=subprocess.run([sys.executable,str(ROOT/"tools"/"rovor_marketing_audio.py"),"--output",str(out),"--style","ambient","--seconds","3","--seed","61"],capture_output=True,text=True)
   self.assertEqual(r.returncode,0,r.stderr)
   m=json.loads((out/"audio-manifest.json").read_text());self.assertFalse(m["imported_recordings"]);self.assertFalse(m["inference_used"])
   self.assertEqual(m["style"],"ambient");self.assertEqual(m["seed"],61)
   with wave.open(str(out/"ROVOR-Original-Backdrop.wav")) as w:self.assertEqual(w.getnframes(),144000);self.assertEqual(w.getnchannels(),2)
   for k in ("whoosh","sparkle","impact","click","rise"):self.assertTrue((out/("ROVOR-SFX-"+k+".wav")).is_file())
   for f in m["files"]:self.assertEqual(hashlib.sha256((out/f["name"]).read_bytes()).hexdigest(),f["sha256"])
 @unittest.skipUnless(shutil.which("inkscape"),"Inkscape required for actual exports")
 def test_real_formats_manifest_and_fail_closed(self):
  with tempfile.TemporaryDirectory() as tmp:
   dest=Path(tmp)/"new-campaign"
   r=subprocess.run([sys.executable,str(SCRIPT),"--brief",str(BRIEF),"--output",str(dest)],capture_output=True,text=True)
   self.assertEqual(r.returncode,0,r.stderr)
   m=json.loads((dest/"manifest.json").read_text());self.assertFalse(m["publication"]);self.assertFalse(m["inference_used"])
   for fmt,size in [("square",(1080,1080)),("story",(1080,1920)),("landscape",(1920,1080))]:
    png=(dest/f"ROVOR-{fmt}.png").read_bytes();self.assertEqual(struct.unpack(">II",png[16:24]),size)
    self.assertIn('viewBox="0 0', (dest/f"ROVOR-{fmt}.svg").read_text())
   for f in m["files"]:
    b=(dest/f["filename"]).read_bytes();self.assertEqual(hashlib.sha256(b).hexdigest(),f["sha256"])
   overwrite=subprocess.run([sys.executable,str(SCRIPT),"--brief",str(BRIEF),"--output",str(dest)],capture_output=True)
   self.assertNotEqual(overwrite.returncode,0)
   bad=json.loads(BRIEF.read_text());bad["headline"][0]="<script>bad</script>";p=Path(tmp)/"bad.json";p.write_text(json.dumps(bad))
   blocked=subprocess.run([sys.executable,str(SCRIPT),"--brief",str(p),"--output",str(Path(tmp)/"forbidden")],capture_output=True)
   self.assertNotEqual(blocked.returncode,0);self.assertFalse((Path(tmp)/"forbidden").exists())
if __name__=="__main__":unittest.main()
