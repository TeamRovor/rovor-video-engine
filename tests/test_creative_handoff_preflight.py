"""Deterministic, network-free checks against temporary public fixture data."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from tools import texture_bundle_preflight as texture
from tools import frame_marker_converter as markers

ROOT=Path(__file__).resolve().parents[1]

class TextureBundleTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name)/'bundle';self.root.mkdir()
        self.manifest=Path(self.temp.name)/'manifest.json'
        (self.root/'textures').mkdir();(self.root/'textures'/'albedo.png').write_bytes(b'fixture')
    def row(self,path='textures/albedo.png',data=b'fixture',required=True):
        return {'path':path,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest(),'required':required}
    def inspect(self,rows):
        self.manifest.write_text(json.dumps({'files':rows}),encoding='utf8')
        return texture.inspect_bundle(self.root,self.manifest)
    def test_valid_missing_mismatch_and_optional(self):
        self.assertEqual(self.inspect([self.row()])['verdict'],'pass')
        optional=self.inspect([self.row(),self.row('roughness.png',required=False)])
        self.assertEqual(optional['verdict'],'pass');self.assertEqual(optional['files'][1]['status'],'missing_optional')
        self.assertEqual(self.inspect([self.row('normal.png')])['files'][0]['status'],'missing_required')
        self.assertEqual(self.inspect([self.row(data=b'changed')])['files'][0]['status'],'digest_mismatch')
        self.assertEqual(self.inspect([self.row(data=b'x')])['files'][0]['status'],'size_mismatch')
    def test_traversal_absolute_duplicate_bad_sizes_and_flags(self):
        for bad in ('../outside.png','/etc/passwd','C:/outside.png','textures\\outside.png','textures//albedo.png','textures/../albedo.png','nul','textures/albedo.png '):
            with self.subTest(bad=bad),self.assertRaises(ValueError):self.inspect([self.row(bad)])
        for rows in ([self.row(),self.row('TEXTURES/ALBEDO.PNG')],[dict(self.row(),bytes=True)],[dict(self.row(),required=1)],[dict(self.row(),sha256='x')]):
            with self.subTest(rows=rows),self.assertRaises(ValueError):self.inspect(rows)
    def test_link_and_external_directory_rejected(self):
        outside=Path(self.temp.name)/'outside';outside.mkdir();(outside/'secret.png').write_bytes(b'fixture')
        try:
            (self.root/'linked.png').symlink_to(outside/'secret.png')
            (self.root/'dirlink').symlink_to(outside,target_is_directory=True)
        except (OSError,NotImplementedError):self.skipTest('symlink creation not available')
        result=self.inspect([self.row('linked.png'),self.row('dirlink/secret.png')]);self.assertEqual(result['verdict'],'fail')
        self.assertTrue(all(r['status']=='unsafe_or_unreadable' for r in result['files']))
    def test_cli_verdict_and_bounded_manifest(self):
        self.inspect([self.row()]);run=lambda:subprocess.run([sys.executable,str(ROOT/'tools'/'texture_bundle_preflight.py'),str(self.root),str(self.manifest)],capture_output=True,text=True,timeout=10)
        r=run();self.assertEqual(r.returncode,0,r.stderr);self.assertEqual(json.loads(r.stdout)['verdict'],'pass')
        self.inspect([self.row('missing.png')]);self.assertEqual(run().returncode,1)
        self.manifest.write_bytes(b' '* (texture.MAX_MANIFEST+1));r=run();self.assertEqual(r.returncode,2);self.assertEqual(json.loads(r.stdout)['verdict'],'invalid_manifest')

class MarkerTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup);self.path=Path(self.temp.name)/'markers.csv'
    def rows(self,text,fps='60'):
        self.path.write_text('marker_name,start_ms,end_ms\n'+text,encoding='utf8')
        return markers.marker_rows(self.path,markers.frame_rate(fps))
    def test_exact_integer_and_rational_boundaries(self):
        self.assertEqual(self.rows('first,0,1000\nsecond,1000,2000\n'),[['first','0','1000',0,60,'ok'],['second','1000','2000',60,120,'ok']])
        self.assertEqual(self.rows('cut,1001,2002\n','30000/1001')[0][3:5],[30,60])
    def test_overlap_and_subframe(self):
        r=self.rows('first,0,100\nsecond,50,51\nthird,100,1000\n')
        self.assertEqual(r[1][5],'overlap;quantized_empty');self.assertEqual(r[2][5],'ok')
    def test_bad_numeric_label_headers_and_unsorted_rows(self):
        for bad in ('cut,-1,100\n','cut,0.5,100\n','cut,50,50\n','=formula,0,100\n','one,20,100\ntwo,10,20\n','cut,0,100,extra\n'):
            with self.subTest(bad=bad),self.assertRaises(ValueError):self.rows(bad)
        self.path.write_text('name,start,end\ncut,0,100\n',encoding='utf8')
        with self.assertRaises(ValueError):markers.marker_rows(self.path,markers.frame_rate('60'))
    def test_cli_preserves_milliseconds_and_flags_issues(self):
        self.rows('first,0,100\nsecond,50,51\n')
        r=subprocess.run([sys.executable,str(ROOT/'tools'/'frame_marker_converter.py'),str(self.path),'--fps','60'],capture_output=True,text=True,timeout=10)
        self.assertEqual(r.returncode,1,r.stderr);self.assertIn('second,50,51,3,3,overlap;quantized_empty',r.stdout)
        self.path.write_text('bad\n',encoding='utf8');r=subprocess.run([sys.executable,str(ROOT/'tools'/'frame_marker_converter.py'),str(self.path)],capture_output=True,text=True,timeout=10)
        self.assertEqual(r.returncode,2);self.assertEqual(r.stdout,'')

if __name__=='__main__':unittest.main()
