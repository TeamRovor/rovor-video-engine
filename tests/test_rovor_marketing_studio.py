"""Actual editable vector exports and fail-closed brief/output handling."""
import hashlib,json,os,shutil,struct,subprocess,sys,tempfile,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
SCRIPT=ROOT/"tools"/"rovor_marketing_studio.py"
BRIEF=ROOT/"tools"/"rovor-marketing-brief.json"
class MarketingStudio(unittest.TestCase):
 def test_doctor_is_local_and_non_publishing(self):
  r=subprocess.check_output([sys.executable,str(SCRIPT),"--doctor"],text=True)
  d=json.loads(r);self.assertFalse(d["inference_used"]);self.assertFalse(d["publication"]);self.assertIn("inkscape",d["available"])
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
